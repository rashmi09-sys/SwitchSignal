// Amounts are displayed as supplied. Never infer a currency code from a symbol.
export function price(raw){
 if(typeof raw!=='string') return null
 const match=/^([£€$]|USD|EUR|GBP)\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(raw.trim().replace(/^Â£/,'£'))
 if(!match) return null
 const cents=Number(match[2].replaceAll(',','')+(match[3]??'').padEnd(2,'0'))
 return Number.isSafeInteger(cents)&&cents>0?{amount:cents/100,currency:match[1]}:null
}
function validUrl(value){
 try{
  const url=new URL(value)
  return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password
 }catch{return false}
}
export function check(recipe,rows,sources){
 const keys={knowledge:['title','excerpt'],jobs:['title','location'],pricing:['product','raw']}[recipe]
 if(!Array.isArray(keys)) throw Error('Unknown recipe')
 const seen=new Set(),errors=[]
 for(const [i,r] of rows.entries()){
  const source=sources.get(r?.url)
  if(!validUrl(r?.url)||typeof source?.text!=='string'||!Number.isFinite(Date.parse(source.date))){
   errors.push([i,'missing source or date']);continue
  }
  const id=recipe==='pricing'?JSON.stringify([r.url,r.product?.trim?.()]):r.url
  if(seen.has(id)) errors.push([i,'duplicate'])
  seen.add(id)
  for(const k of keys) if(typeof r[k]!=='string'||!r[k].trim()||/NOT_FOUND/i.test(r[k])||!source.text.includes(r[k])) errors.push([i,k])
  if(recipe==='knowledge'&&String(r.excerpt??'').trim().length<80) errors.push([i,'short excerpt'])
  if(recipe==='pricing'){
   const parsed=price(r.raw)
   if(!parsed||parsed.currency!==r.currency||parsed.amount!==r.amount) errors.push([i,'price'])
   // Cards must come from the source parser independently of the candidate rows.
   const matches=Array.isArray(source.cards)?source.cards.filter(c=>c?.product===r.product):[]
   if(matches.length!==1||matches[0].raw!==r.raw) errors.push([i,'missing or ambiguous product-price pair'])
  }
 }
 if(rows.length<3) errors.push(['sample','need three rows'])
 return {pass:errors.length===0,errors}
}
