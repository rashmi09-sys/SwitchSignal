import test from 'node:test'
import assert from 'node:assert/strict'
import {call} from './probe.mjs'
import {check} from './checks.mjs'
for(const recipe of ['knowledge','jobs','pricing']){
 const rows=[1,2,3].map(i=>({url:'https://example.org/'+i,title:'Engineer',location:'Remote',excerpt:'Sample text '.repeat(8),amount:10,raw:'£10',currency:'£',product:'Book '+i}))
 const sources=new Map(rows.map(r=>[r.url,{cards:[{product:r.product,raw:r.raw}],date:'2026-12-12',text:Object.values(r).join(' ')}]))
 test(recipe+' accepts sourced rows',()=>assert.ok(check(recipe,rows,sources).pass))
 test(recipe+' rejects duplicates',()=>assert.ok(!check(recipe,[...rows,rows[0]],sources).pass))
 test(recipe+' rejects missing source',()=>assert.ok(!check(recipe,rows,new Map()).pass))
 test(recipe+' rejects altered data',()=>assert.ok(!check(recipe,rows.map(r=>({...r,title:'Fake',amount:100})),sources).pass))
}
test('logs 402 with unknown cost',async()=>{
 const events=[]
 await assert.rejects(call('maps',{},e=>events.push(e),async()=>({status:402,ok:false})))
 assert.equal(events[0].status,402);assert.equal(events[0].credits,null)
})
import {price} from './checks.mjs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const url='https://example.org/catalog'
const cards=[{product:'Red',raw:'$1,299.99'},{product:'Blue',raw:'$1099'},{product:'Green',raw:'Â£10.50'}]
const source={date:'2026-12-12',text:cards.map(c=>c.product+' '+c.raw).join('\n'),cards}
const sources=new Map([[url,source]])
const rows=cards.map(c=>({...c,url,...price(c.raw)}))
test('same-page catalog and garbled pound',()=>{
 assert.deepEqual(price('Â£10.50'),{currency:'£',amount:10.5})
 assert.deepEqual(price('$1,299.99'),{currency:'$',amount:1299.99})
 assert.ok(check('pricing',rows,sources).pass)
})
test('swapping two prices fails even if every token is on the page',()=>{
 const swapped=rows.map((r,i)=>({...rows[[1,0,2][i]],product:r.product}))
 assert.equal(check('pricing',swapped,sources).errors.filter(e=>e[1].includes('pair')).length,2)
})
test('no independent card evidence means no pitch',()=>{
 assert.equal(check('pricing',rows,new Map([[url,{...source,cards:undefined}]])).pass,false)
})
test('ambiguous cards fail',()=>{
 assert.equal(check('pricing',rows,new Map([[url,{...source,cards:[...cards,cards[0]]}]])).pass,false)
})
test('rejects bad grouping, ranges, missing currency and nonpositive prices',()=>{
 for(const v of ['$1,29.99','$1,2,300','$10–20','100','£0','€-1','USD 2.333']) assert.equal(price(v),null)
})
test('GET poll logs no cursor and carries no body',async()=>{
 const events=[]
 await call('batches/abc/items?cursor=private',undefined,e=>events.push(e),async(_,opts)=>{
  assert.equal(opts.method,'GET');assert.ok(!('body' in opts))
  return {status:200,ok:true,json:async()=>({credits_consumed:0})}
 })
 assert.equal(events[0].method,'GET');assert.equal(events[0].credits,0)
 assert.equal(events[0].endpoint,'batches/abc/items')
})
test('failed GET logs network error',async()=>{
 const events=[]
 await assert.rejects(call('batches/abc',undefined,e=>events.push(e),async()=>{throw Error('offline')}))
 assert.equal(events[0].status,'network_error')
})
test('all seven CLI previews produce scrape plans without a key',()=>{
 for(const recipe of ['directory','knowledge','jobs','pricing']){
  for(const index of recipe==='directory'?['1']:['1','2']){
   const result=execFileSync(process.execPath,[fileURLToPath(new URL('./probe.mjs',import.meta.url)),recipe,index],{env:{}})
   assert.equal(JSON.parse(result).at(-1)[0],'scrapes')
  }
 }
})
