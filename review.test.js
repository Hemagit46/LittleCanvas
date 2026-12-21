import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import {randomBytes} from 'node:crypto'
import {count,overview,samples} from './shared.js'

test('counts and moderation totals exclude sample uploads',()=>{
 assert.equal(count(1,'reply','replies'),'1 reply')
 assert.equal(count(0,'reply','replies'),'0 replies')
 assert.equal(overview([{}, {blocked:true}],[...samples,{status:'Pending'},{status:'Discussion',reports:['a','b']}]),
 '2 accounts · 1 suspended account · 1 upload · 0 approved uploads · 1 pending upload · 0 rejected uploads · 1 discussion · 2 open reports')
})

test('isolated Express authorization, moderation, privacy and upload checks',async t=>{
 const secret=randomBytes(32).toString('hex'),origin='https://client.example'
 Object.assign(process.env,{JWT_SECRET:secret,CLIENT_ORIGIN:origin,MONGODB_URI:'mongodb://localhost/unused',CLOUDINARY_URL:'cloudinary://dummy:dummy@dummy',DOTENV_CONFIG_PATH:'nonexistent-test-config'})
 const {app}=await import('./server.js')
 const User=mongoose.model('User'),Entry=mongoose.model('Entry')
 const users=['owner','other','admin','blocked'].map(name=>new User({name,email:name+'@example.org',admin:name==='admin',blocked:name==='blocked',anonymous:true,children:[{name:'PrivateName',age:'5–7'}]}))
 const [owner,other,admin,blocked]=users
 const e=new Entry({image:'private-id',child:owner.children[0].id,owner:owner.id,status:'Pending',reason:'private reason',reports:[{text:'private report'}]})
 t.mock.method(User,'findById',id=>users.find(u=>u.id===id))
 t.mock.method(User,'find',()=>({select:()=>({lean:()=>users})}))
 t.mock.method(Entry,'findById',id=>id===e.id?e:null)
 t.mock.method(Entry,'find',query=>({sort:()=>({lean:()=>!query.$or||query.$or.some(f=>f.status===e.status||f.owner===e.owner)?[e]:[]})}))
 t.mock.method(e,'save',async()=>{})
 const server=app.listen(0,'127.0.0.1')
 t.after(()=>server.close())
 await new Promise(r=>server.once('listening',r))
 const base='http://127.0.0.1:'+server.address().port+'/api/'
 const local=global.fetch
 let calls=0
 t.mock.method(global,'fetch',async url=>{
  assert.match(url,/^https:\/\/res.cloudinary.com\/dummy\/image\/authenticated\/s--/)
  calls++
  return new Response('fixture')
 })
 function request(path,user,body,headers={}){
  if(user)headers.Authorization='Bearer '+jwt.sign({sub:user.id,v:0},secret,{expiresIn:60})
  if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
  return local(base+path,{method:body?'POST':'GET',headers,body})
 }
 const image='image/'+e.id
 for(const status of ['Pending','Rejected']){
  e.status=status
  for(const user of [undefined,other]){
   assert.equal((await request(image,user)).status,404)
   assert.deepEqual((await (await request('feed',user)).json()).entries,[])
  }
 }
 assert.equal(calls,0)
 for(const user of [owner,admin])assert.equal((await request(image,user)).status,200)
 assert.equal((await request(image,blocked)).status,401)
 assert.equal((await request(image,null,null,{Origin:'https://other.example'})).status,403)
 assert.equal((await request('feed',null,null,{Origin:origin})).headers.get('access-control-allow-origin'),origin)
 const act=(user,action,fields={})=>request('action',user,{target:e.id,action,...fields})
 assert.equal((await act(other,'delete')).status,403)
 assert.equal((await act(owner,'moderate',{status:'Approved'})).status,403)
 assert.equal((await act(admin,'moderate',{status:'Rejected',text:' '})).status,400)
 assert.equal((await act(admin,'moderate',{status:'Approved'})).status,204)
 const publicImage=await request(image)
 assert.equal(publicImage.status,200)
 assert.match(publicImage.headers.get('cache-control'),/no-store/)
 const feed=await (await request('feed')).text()
 assert.doesNotMatch(feed,/PrivateName|private-id|private report|@example.org|private reason/)
 assert.equal(JSON.parse(feed).entries[0].artist,'Little artist')
 assert.equal((await act(other,'delete')).status,403)
 assert.equal((await act(admin,'moderate',{status:'Rejected',text:'reason'})).status,204)
 assert.equal((await request(image)).status,404)
 assert.equal((await act(owner,'removeChild',{target:other.children[0].id})).status,403)
 assert.equal((await act(owner,'like',{target:{}})).status,400)
 const fd=new FormData()
 for(const [k,v] of Object.entries({child:owner.children[0].id,age:'5–7',category:'Painting',title:'test',body:'test'}))fd.append(k,v)
 fd.append('image',new Blob(['invalid'],{type:'image/png'}),'test.png')
 for(const user of [other,owner])assert.equal((await request('upload',user,fd)).status,400)
 owner.version++
 assert.equal((await request(image,owner)).status,401)
})
