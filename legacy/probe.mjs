import {appendFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const sites={
 directory:['https://www.ycombinator.com/companies/industry/artificial-intelligence'],
 knowledge:['https://docs.langchain.com/','https://ai-sdk.dev/docs'],
 jobs:['https://jobs.lever.co/spotify','https://job-boards.greenhouse.io/anthropic'],
 pricing:['https://books.toscrape.com/','https://webscraper.io/test-sites/e-commerce/allinone/computers/laptops']
}
export async function call(endpoint,body,log,send=fetch){
 const method=body===undefined?'GET':'POST'
 const event={method,endpoint:endpoint.split('?')[0],timestamp:new Date().toISOString(),credits:null,status:'network_error'}
 try{
  const response=await send('https://api.olostep.com/v1/'+endpoint,{
   method,headers:{Authorization:'Bearer '+process.env.OLOSTEP_API_KEY,'Content-Type':'application/json'},
   ...(method==='POST'?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(60000)})
  event.status=response.status
  if(!response.ok) throw Error('Olostep HTTP '+response.status)
  const data=await response.json()
  event.requestId=data.id??null
  if(Number.isFinite(data.credits_consumed)) event.credits=data.credits_consumed
  return data
 }finally{log(event)}
}
// import.meta.main is undefined before Node 22.18 / 24.2, which made the CLI exit silently
const isMain=process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href
if(isMain){
 const [recipe,index,flag]=process.argv.slice(2)
 const url=sites[recipe]?.[Number(index)-1]
 if(typeof url!=='string') throw Error('Use directory 1 or knowledge, jobs, pricing followed by 1 or 2')
 const calls=[['scrapes',{url_to_scrape:url,formats:['markdown','html']}]]
 if(recipe==='knowledge') calls.unshift(['maps',{url,top_n:12}])
 if(flag && flag!=='--live') throw Error('Unknown option')
 if(flag!=='--live') console.log(JSON.stringify(calls,null,2))
 else{
  if(!process.env.OLOSTEP_API_KEY) throw Error('Set OLOSTEP_API_KEY privately')
  const dir='runs/'+randomUUID()
  mkdirSync(dir,{recursive:true,mode:0o700})
  console.log(dir)
  for(const [endpoint,body] of calls){
   const data=await call(endpoint,body,e=>appendFileSync(dir+'/events.jsonl',JSON.stringify({...e,recipe,url})+'\n'))
   writeFileSync(dir+'/'+endpoint+'.json',JSON.stringify(data))
  }
 }
}
