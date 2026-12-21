import React,{useState as state,useEffect as effect} from 'react'
import {createRoot} from 'react-dom/client'
import axios from 'axios'
import {Palette,Heart,MessageCircle,ArrowRight,ShieldCheck,Images,Upload,Star,LogOut,X,Flag,Menu,Sparkles,Users} from 'lucide-react'
import {BarChart,Bar,ResponsiveContainer,XAxis,Tooltip} from 'recharts'
import {categories,topics,ages,samples,valid,count,overview} from './shared'
import '@fontsource-variable/nunito'
import './style.css'

const api=axios.create({baseURL:import.meta.env.VITE_API_URL||'/api',timeout:30000})
api.interceptors.request.use(c=>{
 if(sessionStorage.token&&c.url!=='/auth')c.headers.Authorization='Bearer '+sessionStorage.token
 return c
})
const go=p=>location.hash=p
const current=()=>location.hash.slice(1)||'Home'
const field=(name,label,maxLength=40,value='',type='text',required=true)=><label>{label}<input {...{name,maxLength,type,required}} defaultValue={value}/></label>
const area=(value='')=><label>Description<textarea required name="body" rows="4" maxLength="1000" defaultValue={value}/></label>
const select=(name,label,list,value,change)=><label>{label}<select name={name} defaultValue={value} onChange={change}>{list.map(x=><option key={x}>{x}</option>)}</select></label>
const passwordHelp='Use at least 10 characters including a letter and number, up to 72 bytes.'
function Artwork({item:e}){
 const [src,set]=state('')
 effect(()=>{
 if(e.tile!=null)return
 let alive=true,url
 api.get('/image/'+e._id,{responseType:'blob'}).then(r=>{if(alive)set(url=URL.createObjectURL(r.data))}).catch(()=>set('error'))
 return ()=>{alive=false;if(url)URL.revokeObjectURL(url)}
 },[e._id])
 return e.tile!=null?<div role="img" aria-label={e.title} className="art" style={{backgroundPosition:(e.tile%2*100)+'% '+(e.tile>1?100:0)+'%'}}/>:src&&src!=='error'?<img className="art" src={src} alt={e.title}/>:<div className="art pulse">{src?'Image unavailable':''}</div>
}
function UploadForm({childrenList,submit}){
 const [file,set]=state(),[child,choose]=state(childrenList[0])
 effect(()=>()=>{if(file)URL.revokeObjectURL(file)},[file])
 if(!child)return <a href="#Profile">Create a child profile first →</a>
 return <form onSubmit={submit}><label>Little artist<select name="child" onChange={e=>choose(childrenList[e.target.selectedIndex])}>{childrenList.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
 <label>Age group<input readOnly name="age" value={child.age}/></label>
 <label>Artwork · JPEG, PNG or WebP up to 5 MB<input required name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
 const f=e.target.files[0]
 const bad=f&&(f.size>5242880||!['image/jpeg','image/png','image/webp'].includes(f.type))
 e.target.setCustomValidity(bad?'Choose a JPEG, PNG or WebP up to 5 MB':'')
 e.target.reportValidity();set(!bad&&f?URL.createObjectURL(f):null)
 }}/></label>{file&&<img src={file} alt="Upload preview"/>}
 {field('title','Artwork title',90)}{area()}{select('category','Category',categories)}
 <small>Leave out faces, full names, schools and locations. A moderator reviews every submission.</small><button>Submit for approval</button></form>
}
function App(){
 const [page,pageSet]=state(current),[data,set]=state({entries:[],users:[]}),[loading,load]=state(true),[offline,off]=state(false)
 const [menu,toggle]=state(false),[register,reg]=state(false),[toast,say]=state(''),[busy,wait]=state(false)
 const [query,search]=state(''),[cat,filter]=state('All categories'),[age,group]=state('All ages'),[sort,order]=state('Newest')
 const [selected,open]=state(),[reply,respond]=state(),[,edit]=state()
 effect(()=>{respond(null)},[selected])
 const {me,entries,users}=data
 const item=entries.find(e=>e._id===selected)
 const art=entries.filter(e=>e.status==='Approved'),mine=entries.filter(e=>e.mine&&e.status!=='Discussion'),posts=entries.filter(e=>e.status==='Discussion')
 const forum=page==='Community',home=page==='Home',auth=page==='Account'
 const locked=!home&&!auth&&page!=='Gallery'&&!me
 async function refresh(){
 try{set((await api.get('/feed')).data);off(false)}
 catch(err){
 if(err.response?.status===401){sessionStorage.removeItem('token');say('Session expired. Sign in again.');return refresh()}
 off(true);set({entries:samples,users:[]})
 }finally{load(false)}
 }
 effect(()=>{refresh();const hash=()=>{pageSet(current());toggle(false);open(null);respond(null);edit(null);search('');group('All ages');filter('All categories');window.scrollTo(0,0)}
 window.addEventListener('hashchange',hash);return()=>window.removeEventListener('hashchange',hash)},[])
 effect(()=>{if(toast){const t=setTimeout(()=>say(''),4200);return()=>clearTimeout(t)}},[toast])
 async function run(action,target,values={},done){
 if(busy)return
 if(!me&&action!=='auth'){reg(false);open(null);go('Account');return}
 wait(true)
 try{
 if(values.password&&!valid(values.password))throw Error(passwordHelp)
 if(action==='auth'){
 sessionStorage.token=(await api.post('/auth',{...values,register})).data
 if(auth)go('Dashboard')
 }else if(action==='upload'){await api.post('/upload',values);go('Dashboard')}
 else await api.post('/action',{...values,action,target})
 if(action==='logout'||(action==='profile'&&values.password)){sessionStorage.removeItem('token');set({entries:[],users:[]});go('Home')}
 done?.();await refresh();say(action==='upload'?'Sent for review':action==='logout'?'Signed out':action==='auth'?'Welcome to LittleCanvas!':'Saved')
 }catch(err){
 if(action==='logout'){sessionStorage.removeItem('token');set({entries:[],users:[]});go('Home');await refresh();say('Signed out locally. Other sessions may still be active.');return}
 if(err.response?.status===401){sessionStorage.removeItem('token');open(null);go('Account');await refresh()}
 say(err.response?.data?.error||(err.isAxiosError?'Cannot reach LittleCanvas. Please retry.':err.message))}
 finally{wait(false)}
 }
 const submit=(a,t,done)=>event=>{
 event.preventDefault()
 const form=event.currentTarget,fd=new FormData(form)
 run(a,t,a==='upload'?fd:Object.fromEntries(fd),()=>{if(!['profile','child'].includes(a)||!t)form.reset();done?.()})
 }
 const remove=(e,a='delete')=>{if(confirm('Delete '+(e.title||e.name)+'? This cannot be undone.'))run(a,e._id)}
 const join=<a className="btn" href={me?'#Upload':'#Account'} onClick={()=>reg(true)}>{me?'Upload artwork':'Get started'} <ArrowRight/></a>
 const like=e=><button className="plain" aria-label="Like" aria-pressed={!!e.liked} onClick={()=>run('like',e._id)}><Heart fill={e.liked?'currentColor':'none'}/>{e.likes}</button>
 const cards=list=>!list.length?<p className="box">No artwork here yet.</p>:<div className="cards">{list.map(e=><article key={e._id}>
 <button className="cover" onClick={()=>open(e._id)}><Artwork item={e}/><strong>{e.title}</strong></button>
 <div className="row px-4 pb-4"><small>{e.artist} · {e.age}</small>{e.status==='Approved'?like(e):<b>{e.status}</b>}</div>{e.reason&&<p className="px-4 pb-4">{e.reason}</p>}</article>)}</div>
 const thread=e=><button className="box thread" key={e._id} onClick={()=>open(e._id)}><small>{e.category} · {e.artist}</small><h3>{e.title}</h3><p>{e.body}</p><span><MessageCircle/> {count(e.comments.length,'reply','replies')}</span></button>
 const postForm=e=><form key={e?._id} onSubmit={submit(e?'edit':'post',e?._id,()=>edit(null))}>{field('title','Discussion title',90,e?.title)}{area(e?.body)}{select('category','Topic',topics,e?.category)}<button>{e?'Save changes':'Publish discussion'}</button></form>
 const filters=<div className="filters"><label>Search<input type="search" placeholder={forum?'Search discussions':'Find artwork'} value={query} onChange={e=>search(e.target.value)}/></label>
 {select('category','Category',['All categories',...(forum?topics:categories)],cat,e=>filter(e.target.value))}
 {!forum&&select('age','Age group',['All ages',...ages],age,e=>group(e.target.value))}
 {select('sort','Sort by',forum?['Newest','Most replies']:['Newest','Most liked','Title'],sort,e=>order(e.target.value))}</div>
 const results=(forum?posts:art).filter(e=>(cat==='All categories'||cat===e.category)&&(forum||age==='All ages'||age===e.age)&&[e.title,e.body,e.artist].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='Most liked'?b.likes-a.likes:sort==='Title'?a.title.localeCompare(b.title):sort==='Most replies'?b.comments.length-a.comments.length:0)
 const stats=['Approved','Pending','Rejected'].map((name,i)=>({name,count:mine.filter(e=>e.status===name).length,fill:['#45ae90','#f5b15c','#ed8184'][i]}))
 const queue=entries.filter(e=>e.status==='Pending'||e.reports?.length)
 const discussion=item?.status==='Discussion'
 const links=['Home','Gallery','Community',...(me?['Dashboard','Profile',...(me.admin?['Admin']:[])]:[])]
 return <>
 <header><div className="wrap row"><a className="logo" href="#Home"><Palette/>Little<span>Canvas</span></a>
 <nav className={menu?'show':''}>{links.map(p=><a key={p} onClick={()=>toggle(false)} className={page===p?'active':''} href={'#'+p}>{p}</a>)}</nav>
 <div className="actions">{me?<button className="plain" aria-label="Logout" onClick={()=>run('logout')}><LogOut/></button>:<a href="#Account" onClick={()=>reg(false)}>Log in</a>}{join}<button className="plain mobile" aria-label="Navigation" aria-expanded={menu} onClick={()=>toggle(!menu)}><Menu/></button></div></div></header>
 <fieldset disabled={busy}>
 {home&&<section className="hero"><div className="wrap">
 <div><span className="badge"><ShieldCheck/> Safe, parent-led community</span>
 <h1>Where Little<br/>Artists <em>Shine</em><Sparkles/></h1>
 <p>Celebrate your child’s creativity, share their artwork, and connect with a community of supportive parents.</p>
 <div className="actions"><a className="btn" href="#Gallery"><Images/> Explore gallery</a><a className="btn light" href="#Upload"><Upload/> Share artwork</a></div></div>
 <img src="/hero.png" alt="Crayon drawing of a rainbow over a cottage"/></div></section>}
 <main className="wrap">
 {loading?<div className="pulse h-60"/>:<>
 {offline&&<p role="status">Gallery preview · Server unavailable. <button className="plain" onClick={refresh}>Retry</button></p>}
 {home?<><div className="row section"><h2><Star/> Featured artwork</h2><a href="#Gallery">View all <ArrowRight/></a></div>{cards(art.slice(0,4))}
 <h2>Explore by category</h2><div className="actions flex-wrap">{categories.map(c=><button key={c} className="light" onClick={()=>{go('Gallery');setTimeout(()=>filter(c),60)}}>{c}</button>)}</div>
 <div className="grid md:grid-cols-2 gap-6 my-12"><section className="box mint"><Users/><h2>Parent community</h2><p>Swap project ideas, discover new materials and celebrate creative milestones with other parents.</p><a href="#Community">Join the conversation →</a></section>
 <section className="box peach"><ShieldCheck/><h2>Room to create safely</h2><p>Parents manage profiles. Every artwork is reviewed before publication. Use nicknames and keep personal details private.</p>{join}</section></div></>:
 locked||auth?me?<a href="#Dashboard">Open dashboard</a>:<section className="narrow"><h2>{register?'Create a parent account':'Welcome back'}</h2>
 <form onSubmit={submit('auth')}>{register&&field('name','Parent display name')}{field('email','Email',254,'','email')}{field('password','Password',72,'','password')}<small>{passwordHelp}</small>
 <button>{register?'Register':'Log in'}</button><button type="button" className="plain" onClick={()=>reg(!register)}>{register?'Already registered? Log in':'New here? Create an account'}</button></form></section>:
 page==='Gallery'||forum?<><h2>{forum?'Parent community':'Artwork gallery'}</h2>
 {forum&&<details><summary>Start a discussion</summary>{postForm()}</details>}{filters}{forum?results.length?results.map(thread):<p>No discussions found.</p>:cards(results)}</>:
 page==='Upload'?<section className="narrow"><h2>Share artwork</h2><UploadForm childrenList={me.children} submit={submit('upload')}/></section>:
 page==='Dashboard'?<><h2>Hello, {me.name}</h2><div className="grid md:grid-cols-2 gap-5"><section className="box mint"><h3>Your little artists</h3>{me.children.map(c=><p key={c._id}>{c.name} · {c.age}</p>)}<a href="#Profile">Manage profiles →</a><p>{count(posts.filter(e=>e.mine).length,'discussion')} · {count(mine.reduce((n,e)=>n+e.likes,0),'like')} · {count(entries.filter(e=>e.mine).reduce((n,e)=>n+e.comments.filter(c=>!c.mine).length,0),'comment')} received</p>{join}</section>
 <section className="box"><h3>{count(mine.length,'upload')}</h3>{stats.map(s=><small key={s.name}>{s.name} {s.count}　</small>)}<ResponsiveContainer width="100%" height={160}><BarChart data={stats}><XAxis dataKey="name"/><Tooltip/><Bar dataKey="count" radius={6}/></BarChart></ResponsiveContainer></section></div><h2>Recent uploads</h2>{cards(mine.slice(0,4))}<h2>Recent discussions</h2>{posts.slice(0,2).map(thread)}<a href="#Community">Visit community →</a></>:
 page==='Profile'?<><h2>Profile & privacy</h2><div className="grid md:grid-cols-2 gap-6"><form onSubmit={submit('profile')}><b>{me.email}</b>{field('name','Parent display name',40,me.name)}<label><input type="checkbox" name="anonymous" defaultChecked={me.anonymous}/> Hide artist nicknames in the gallery</label><small>Parent display names appear on comments and discussions.</small>{field('current','Current password for password changes',72,'','password',false)}{field('password','New password (optional)',72,'','password',false)}<small>{passwordHelp}</small><button>Save settings</button></form>
 <section><h3>Child profiles</h3>{[...me.children,null].map(c=><form key={c?._id||'new'} onSubmit={submit('child',c?._id)}>{field('name','Artist nickname',24,c?.name)}{select('age','Age group',ages,c?.age)}<button>{c?'Update':'Add child'}</button>{c&&<button type="button" className="plain" onClick={()=>remove(c,'removeChild')}>Delete profile only</button>}</form>)}</section></div><h2>My artwork</h2>{cards(mine)}</>:
 page==='Admin'&&me.admin?<><h2>Community overview</h2><p>{overview(users,entries)}</p><h2>Moderation queue</h2>{!queue.length&&<p>All caught up.</p>}{queue.map(e=><button className="thread box" key={e._id} onClick={()=>open(e._id)}>{e.title} · {e.status} · {count(e.reports.length,'report')}</button>)}<h2>Accounts</h2>{users.map(u=><div className="row box" key={u._id}>{u.name} · {u.email}{u.admin?'Admin':<button onClick={()=>run('block',u._id)}>{u.blocked?'Restore':'Suspend'}</button>}</div>)}</>:<a href="#Home">Return home</a>}
 </>}</main></fieldset>
 {item&&<dialog ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={()=>open(null)}><fieldset disabled={busy}><div className="row"><h3>{item.title}</h3><button className="plain" aria-label="Close" onClick={()=>{open(null);respond(null);edit(null)}}><X/></button></div>
 {!discussion&&<Artwork item={item}/>}<small>{item.artist} · {item.category} {item.age} · {item.status}</small><p>{item.body}</p><p>{item.reason}</p>
 {item.status==='Approved'&&like(item)}
 {discussion&&item.mine&&<details><summary>Edit post</summary>{postForm(item)}</details>}
 {(item.mine||me?.admin)&&<button className="plain" onClick={()=>remove(item)}>Delete</button>}
 {me?.admin&&<section className="box">{item.reports.map((r,i)=><p key={i}>Report · {r}</p>)}{!!item.reports.length&&<button onClick={()=>run('dismiss',item._id)}>Dismiss reports</button>}
 {!discussion&&<><button onClick={()=>run('moderate',item._id,{status:'Approved'})}>Approve</button><form onSubmit={submit('moderate',item._id)}><input hidden readOnly name="status" value="Rejected"/>{field('text','Rejection reason',300)}<button>Reject</button></form></>}</section>}
 {item.comments.map(c=><div key={c._id} className="comment"><b>{c.name}</b>{c.parent&&<small> ↳ {item.comments.find(x=>x._id===c.parent)?.text?.slice(0,60)||'Removed'}</small>}<p>{c.text}</p>{me&&<button className="plain" onClick={()=>respond(c)}>Reply</button>}{me?.admin&&<button className="plain" onClick={()=>run('hide',item._id,{comment:c._id})}>Remove</button>}</div>)}
 {me?<>{(discussion||item.status==='Approved')&&<form onSubmit={submit('comment',item._id,()=>respond(null))}>{reply&&<><input hidden name="parent" value={reply._id} readOnly/><button type="button" className="plain" onClick={()=>respond(null)}>Replying to {reply.name} ×</button></>}{field('text','Comment',500)}<button>Send</button></form>}
 <details><summary><Flag/> Report content</summary><form onSubmit={submit('report',item._id,()=>open(null))}>{field('text','What concerns you?',300)}<button>Send report</button></form></details></>:<a href="#Account" onClick={()=>open(null)}>Log in to comment or report</a>}</fieldset>{toast&&<output>{toast}</output>}</dialog>}
 {!item&&(toast||busy)&&<output>{busy?'Working…':toast}</output>}
 <footer>LittleCanvas · Children Creative Art Showcase & Parent Community Portal</footer></>
}
createRoot(document.getElementById('root')).render(<App/>)
