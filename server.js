import 'dotenv/config'
import express from 'express'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import multer from 'multer'
import sharp from 'sharp'
import {v2 as cloud} from 'cloudinary'
import cors from 'cors'
import helmet from 'helmet'
import {rateLimit} from 'express-rate-limit'
import {samples,categories,ages,topics,valid} from './shared.js'

const {JWT_SECRET:key,MONGODB_URI,CLIENT_ORIGIN,CLOUDINARY_URL,PORT=4000}=process.env
if(!key||key.length<32||!MONGODB_URI||!CLOUDINARY_URL) throw Error('Configure MongoDB, Cloudinary and a 32+ character JWT_SECRET')
const model=(name,fields)=>mongoose.model(name,new mongoose.Schema(fields,{timestamps:true,optimisticConcurrency:true}))
const User=model('User',{name:String,email:{type:String,unique:true},hash:String,admin:Boolean,blocked:Boolean,anonymous:Boolean,version:{type:Number,default:0},children:[{name:String,age:String}]})
const Entry=model('Entry',{owner:{type:String,index:true},child:String,title:String,body:String,category:String,age:String,tile:Number,artist:String,image:String,status:{type:String,index:true},reason:String,likes:[String],comments:[{author:String,text:String,parent:String}],reports:[{author:String,text:String}]})
if(import.meta.main){
await mongoose.connect(MONGODB_URI)
await User.init()
if(process.argv.includes('--promote')){
 const u=await User.findOneAndUpdate({email:process.argv.at(-1).toLowerCase()},{admin:true,$inc:{version:1}})
 if(!u) throw Error('Unknown account')
 await mongoose.disconnect()
 process.exit()
}
for(const {_id,likes,...data} of samples) await Entry.updateOne({_id},{$setOnInsert:data},{upsert:true,timestamps:false})
}
export const app=express()
const production=process.env.NODE_ENV==='production'||process.env.RENDER
const origin=CLIENT_ORIGIN||(!production&&'http://localhost:5173')
if(!origin||!/^https?:\/\//.test(origin)||new URL(origin).origin!==origin||(production&&!origin.startsWith('https://')))throw Error('Set CLIENT_ORIGIN to the exact frontend origin')
const oid=value=>typeof value==='string'&&/^[a-f0-9]{24}$/i.test(value)
if(process.env.RENDER) app.set('trust proxy',1)
app.use(helmet())
app.use(cors({
 origin,
 methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
 allowedHeaders:['Content-Type','Authorization'],
 optionsSuccessStatus:204
}))
app.use((req,res,next)=>{
 res.set('Cache-Control','private, no-store')
 if(req.headers.origin&&req.headers.origin!==origin)return res.status(403).json({error:'Origin denied'})
 next()
})
app.use(rateLimit({limit:180,windowMs:60000,skip:req=>req.path==='/api/health'}))
app.use(express.json({limit:'20kb'}))
app.post(['/api/auth','/api/action'],(req,res,next)=>{
 check(req.body&&typeof req.body==='object'&&!Array.isArray(req.body),'Expected a JSON object')
 next()
})
function check(ok,message='Invalid request',status=400){if(!ok) throw Object.assign(Error(message),{status})}
function str(value,max=60){
 check(typeof value==='string'&&value.trim()&&value.trim().length<=max,'Enter 1â€“'+max+' characters')
 return value.trim()
}
function choice(value,list){check(list.includes(value),'Choose a valid option');return value}
const id=u=>String(u._id)
const profile=u=>({_id:u._id,name:u.name,email:u.email,admin:u.admin,blocked:u.blocked})
app.get('/api/health',(req,res)=>res.status(mongoose.connection.readyState===1?200:503).json({ready:mongoose.connection.readyState===1}))
app.post('/api/auth',rateLimit({limit:12,windowMs:900000}),async(req,res)=>{
 const {password,register,name}=req.body
 check(register===undefined||typeof register==='boolean','Invalid registration flag')
 const email=str(req.body.email,254).toLowerCase()
 check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&valid(password),'Check your email and password requirements')
 const u=register?await User.create({name:str(name,40),email,hash:await bcrypt.hash(password,12)}):await User.findOne({email})
 check(u&&!u.blocked&&(register||await bcrypt.compare(password,u.hash)),'Invalid credentials or suspended account',403)
 res.json(jwt.sign({sub:id(u),v:u.version},key,{expiresIn:'4h'}))
})
app.use(async(req,res,next)=>{
 if(req.headers.authorization){
 check(/^Bearer \S+$/i.test(req.headers.authorization),'Please sign in again',401)
 let token
 try{token=jwt.verify(req.headers.authorization.slice(7),key,{algorithms:['HS256']})}catch{}
 const u=token&&oid(token.sub)&&Number.isInteger(token.v)&&await User.findById(token.sub)
 check(u&&!u.blocked&&u.version===token.v,'Please sign in again',401)
 req.user=u
 }
 next()
})
const visible=(e,u)=>e.status==='Approved'||!!(u&&(u.admin||e.owner===id(u)||e.status==='Discussion'))
app.get('/api/feed',async({user:u},res)=>{
 const users=await User.find().select(u?.admin?'name email admin blocked anonymous children':'name anonymous children').lean()
 const map=new Map(users.map(p=>[id(p),p]))
 const entries=await Entry.find(u?.admin?{}:{$or:[{status:'Approved'},...(u?[{owner:id(u)},{status:'Discussion'}]:[])]}).sort({createdAt:-1}).lean()
 res.json({me:u&&{...profile(u),anonymous:u.anonymous,children:u.children},users:u?.admin?users.map(profile):[],entries:entries.map(e=>{
 const p=map.get(e.owner),mine=!!u&&e.owner===id(u)
 return {_id:e._id,title:e.title,body:e.body,age:e.age,category:e.category,status:e.status,tile:e.tile,mine,
 artist:e.artist||(e.status==='Discussion'?p?.name:p?.anonymous?null:p?.children.find(c=>id(c)===e.child)?.name)||'Little artist',
 likes:e.likes.length,liked:!!u&&e.likes.includes(id(u)),reason:(mine||u?.admin)?e.reason:undefined,
 reports:u?.admin?e.reports.map(r=>r.text):undefined,
 comments:e.comments.map(c=>({_id:c._id,text:c.text,parent:c.parent,mine:!!u&&c.author===id(u),name:map.get(c.author)?.name||'Parent'}))}
 })})
})
app.get('/api/image/:id',async(req,res)=>{
 check(oid(req.params.id),'Unavailable',404)
 const e=await Entry.findById(req.params.id)
 check(e?.image&&['Approved','Pending','Rejected'].includes(e.status)&&visible(e,req.user),'Unavailable',404)
 const response=await fetch(cloud.url(e.image,{type:'authenticated',secure:true,sign_url:true}),{redirect:'error',signal:AbortSignal.timeout(15000)})
 check(response.ok,'Image unavailable',502)
 res.set('Cache-Control','private, no-store').type('webp').send(Buffer.from(await response.arrayBuffer()))
})
app.use((req,res,next)=>{check(req.user,'Sign in first',401);next()})
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5242880,fields:10,files:1,parts:12,fieldSize:8192,fieldNameSize:64}})
app.post('/api/upload',rateLimit({limit:15,windowMs:3600000}),upload.single('image'),async({body:b,user:u,file},res)=>{
 check(oid(b.child),'Select a child profile')
 const child=u.children.id(b.child)
 check(child&&file&&child.age===b.age,'Check the child, age group and file')
 const data={owner:id(u),child:id(child),age:b.age,title:str(b.title,90),body:str(b.body,1000),category:choice(b.category,categories),status:'Pending'}
 let buffer
 try{
 const img=sharp(file.buffer,{limitInputPixels:24000000})
 const meta=await img.metadata()
 if((meta.pages||1)===1&&['png','jpeg','webp'].includes(meta.format)&&file.mimetype==='image/'+meta.format) buffer=await img.rotate().resize(1800,1800,{fit:'inside',withoutEnlargement:true}).webp().toBuffer()
 }catch{}
 check(buffer,'Use a valid JPEG, PNG or WebP up to 24 megapixels')
 const asset=await new Promise((resolve,reject)=>cloud.uploader.upload_stream({type:'authenticated',folder:'littlecanvas'},(err,r)=>err?reject(err):resolve(r)).end(buffer))
 try{await Entry.create({...data,image:asset.public_id})}catch(err){await cloud.uploader.destroy(asset.public_id,{type:'authenticated'});throw err}
 res.sendStatus(201)
})
app.post('/api/action',async({user:u,body:b},res)=>{
 const {action:a,target:t}=b,uid=id(u)
 if(t!=null)check(oid(t),'Invalid identifier')
 const allow=ok=>check(ok,'Action unavailable',403)
 const post=()=>({title:str(b.title,90),body:str(b.body,1000),category:choice(b.category,topics)})
 if(a==='block'){
 allow(u.admin&&typeof t==='string')
 const p=await User.findById(t)
 allow(p&&!p.admin)
 p.blocked=!p.blocked;p.version++;await p.save()
 }else if(a==='post') await Entry.create({...post(),status:'Discussion',owner:uid})
 else if(['child','removeChild','profile','logout'].includes(a)){
 if(a==='profile'){
 check([undefined,true,false,'on'].includes(b.anonymous),'Invalid privacy setting')
 u.name=str(b.name,40);u.anonymous=!!b.anonymous
 if(b.password){
 check(valid(b.password)&&valid(b.current)&&await bcrypt.compare(b.current,u.hash),'Check current and new passwords')
 u.hash=await bcrypt.hash(b.password,12);u.version++
 }
 }else if(a==='logout')u.version++
 else if(a==='removeChild'){
 const child=u.children.id(t)
 allow(child)
 child.deleteOne()
 }
 else{
 const data={name:str(b.name,24),age:choice(b.age,ages)}
 if(t){const c=u.children.id(t);check(c);Object.assign(c,data)}
 else u.children.push(data)
 }
 await u.save()
 }else{
 allow(typeof t==='string')
 const e=await Entry.findById(t)
 allow(e&&visible(e,u))
 const discussion=e.status==='Discussion'
 switch(a){
 case 'edit':allow(discussion&&e.owner===uid);Object.assign(e,post());break
 case 'delete':
 allow(e.owner===uid||u.admin)
 if(e.image)await cloud.uploader.destroy(e.image,{type:'authenticated',invalidate:true})
 await e.deleteOne();return res.sendStatus(204)
 case 'moderate':
 allow(u.admin&&!discussion)
 e.status=choice(b.status,['Approved','Rejected'])
 e.reason=e.status==='Rejected'?str(b.text,300):'';e.reports=[];break
 case 'dismiss':allow(u.admin);e.reports=[];break
 case 'hide':allow(u.admin);check(oid(b.comment)&&e.comments.id(b.comment));e.comments.pull(b.comment);break
 case 'report':
 check(!e.reports.some(r=>r.author===uid),'Already reported')
 e.reports.push({author:uid,text:str(b.text,300)});break
 case 'like':
 allow(e.status==='Approved')
 if(e.likes.includes(uid))e.likes.pull(uid);else e.likes.push(uid)
 break
 case 'comment':
 allow(discussion||e.status==='Approved')
 if(b.parent!=null)check(oid(b.parent)&&e.comments.id(b.parent))
 e.comments.push({author:uid,text:str(b.text,500),parent:b.parent});break
 default:check(false)
 }
 await e.save()
 }
 res.sendStatus(204)
})
app.use((err,req,res,next)=>{
 if(err instanceof multer.MulterError)return res.status(400).json({error:'Select one image up to 5 MB'})
 if(err.code===11000)return res.status(409).json({error:'Email already registered'})
 if(err.name==='VersionError')return res.status(409).json({error:'Content changed. Refresh and retry.'})
 if(err.type==='entity.parse.failed'||err.name==='CastError')return res.status(400).json({error:'Invalid request'})
 if(err.type==='entity.too.large')return res.status(413).json({error:'Request too large'})
 const safe=err.status>=400&&err.status<500&&!err.type
 res.status(safe?err.status:500).json({error:safe?err.message:'Request failed. Please try again.'})
})
if(import.meta.main)app.listen(PORT)

