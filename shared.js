export const categories=['Painting','Drawing','Crafts','Digital art','Mixed media'], ages=['Under 5','5–7','8–10','11–13','14–17'], topics=['Creative ideas','Materials','Parenting','Celebrations']
export const samples=['Marmalade','To the Moon','Wildflowers','Rainbow Valley'].map((title,i)=>({_id:'00000000000000000000000'+i,title,tile:[1,2,3,0][i],category:categories[i%2],age:ages[i%3+1],artist:['Sunny','Comet','Poppy','Sky'][i],status:'Approved',comments:[],likes:0}))
export const valid=p=>typeof p==='string'&&p.length>=10&&/\d/.test(p)&&/[a-z]/i.test(p)&&new TextEncoder().encode(p).length<=72

export const count=(n,word,plural=word+'s')=>n+' '+(n===1?word:plural)
export function overview(users,entries){
 const uploads=entries.filter(e=>e.tile==null&&e.status!=='Discussion')
 return [
  count(users.length,'account'),count(users.filter(u=>u.blocked).length,'suspended account'),
  count(uploads.length,'upload'),
  ...['Approved','Pending','Rejected'].map(status=>count(uploads.filter(e=>e.status===status).length,status.toLowerCase()+' upload')),
  count(entries.filter(e=>e.status==='Discussion').length,'discussion'),
  count(entries.reduce((n,e)=>n+(e.reports?.length||0),0),'open report')
 ].join(' · ')
}
