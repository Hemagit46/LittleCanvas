import test from 'node:test'
import assert from 'node:assert/strict'
import {valid,ages,categories,samples} from './shared.js'
test('password policy includes bcrypt byte limit',()=>{
 for(const v of ['short1','onlyletters','1234567890','a1'+'é'.repeat(36),null])assert.equal(valid(v),false)
 assert.ok(valid('abcdefghi1'))
 assert.ok(valid('a1'+'é'.repeat(35)))
})
test('preview assets correspond to four approved gallery entries',()=>{
 assert.equal(new Set(samples.map(s=>s.tile)).size,4)
 for(const s of samples){
 assert.equal(s.status,'Approved')
 assert.ok(ages.includes(s.age)&&categories.includes(s.category))
 }
})
test('live moderation and ownership',{skip:process.env.TEST_DISPOSABLE!=='yes'||!process.env.TEST_API},async()=>{
 const url=process.env.TEST_API
 async function send(path,body,token,expected=200){
 const file=body instanceof FormData
 const r=await fetch(url+path,{method:body?'POST':'GET',headers:{...token&&{Authorization:'Bearer '+token},...body&&!file&&{'Content-Type':'application/json'}},body:file?body:JSON.stringify(body)})
 assert.equal(r.status,expected,path)
 if(expected===200)return r.json()
 }
 const admin=await send('/auth',{email:process.env.TEST_ADMIN,password:process.env.TEST_PASSWORD})
 const parent=await send('/auth',{register:true,name:'Tester',email:crypto.randomUUID()+'@example.org',password:crypto.randomUUID()+'1',admin:true})
 const action=(action,target,extra={},token=parent,status=204)=>send('/action',{action,target,...extra},token,status)
 await action('child',null,{name:'Bee',age:ages[1]})
 const me=(await send('/feed',undefined,parent)).me
 assert.ok(!me.admin)
 const fd=new FormData()
 for(const [k,v] of Object.entries({child:me.children[0]._id,title:'Test',body:'Testing',category:categories[0],age:ages[1]}))fd.append(k,v)
 fd.append('image',new Blob([await (await import('node:fs/promises')).readFile('public/hero.png')],{type:'image/png'}),'test.png')
 await send('/upload',fd,parent,201)
 const entry=async token=>(await send('/feed',undefined,token)).entries
 const target=(await entry(parent)).find(e=>e.mine)._id
 try{
 assert.ok(!(await entry()).some(e=>e._id===target))
 await send('/image/'+target,undefined,undefined,404)
 await action('moderate',target,{status:'Approved'},parent,403)
 await action('moderate',target,{status:'Approved'},admin)
 assert.ok((await entry()).some(e=>e._id===target))
 await action('report',target,{text:'Review'})
 assert.deepEqual((await entry(admin)).find(e=>e._id===target).reports,['Review'])
 await action('moderate',target,{status:'Rejected',text:'Removed'},admin)
 assert.ok(!(await entry()).some(e=>e._id===target))
 await send('/image/'+target,undefined,undefined,404)
 }finally{await action('delete',target)}
})

