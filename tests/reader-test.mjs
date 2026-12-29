import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {build} from '../src/reader.mjs'
import {collection} from '../src/render.mjs'
import post from '../examples/oauth/subject.json' with {type:'json'}

const now=Date.parse('2026-04-01T10:00:00Z')
const did='did:plc:abcdefghijklmnopqrstuvwx',rkey='3mukckkmwhu2u'
const uri='at://'+did+'/'+collection+'/'+rkey
const cid='bafyreia'+'a'.repeat(51)
const value={$type:collection,subject:post.subject,createdAt:new Date(now).toISOString(),text:'<img src=x> €\n'+'w'.repeat(900)}
const record={uri,cid,value}
const candidate={did,rkey,collection}
const offline=()=>{throw Error('offline')}
function fixture({index=true,server='https://eurosky.social',reply=[200,record],calls=[]}={}){
  return (host,path,params)=>{
    calls.push(host)
    if(host==='constellation.microcosm.blue'){
      if(!index)return offline()
      return [200,params.cursor?{records:[candidate,candidate]}:{records:[],cursor:'next'}]
    }
    if(host==='plc.directory')return [200,{id:did,service:[{type:'AtprotoPersonalDataServer',id:'#atproto_pds',serviceEndpoint:server}]}]
    if(host==='eurosky.social')return reply
    throw Error('Unexpected host')
  }
}
const first=build({subject:post.subject,now,read:fixture()})
assert.deepEqual(first.ledger,[uri])
assert.equal(first.snapshot.incomplete,false)
assert.equal(first.snapshot.rows.length,1)
assert.ok(first.html.includes('&lt;img src=x&gt;'))
const previous={...first.snapshot,ledger:first.ledger}
const replay=(read,options={})=>build({subject:post.subject,previous,now:now+1000,read,...options})
const edit={...record,cid:'bafyreia'+'c'.repeat(50)+'a',value:{...value,text:'edited'}}
const changed=replay(fixture({index:false,reply:[200,edit]}))
assert.equal(changed.snapshot.rows[0].cid,edit.cid)
assert.ok(changed.html.includes('edited')&&!changed.html.includes('&lt;img'))
assert.equal(changed.snapshot.rows[0].stale,false)
const cached=replay(offline)
assert.ok(cached.html.includes('Cached'))
assert.equal(cached.snapshot.rows[0].verifiedAt,now)
assert.equal(replay(offline,{now:now+7*86400000}).snapshot.rows.length,0)
for(const status of [404,429,503]){
  assert.equal(replay(fixture({reply:[status,{}]})).snapshot.rows[0].stale,true)
}
const removed=replay(fixture({reply:[400,{error:'RecordNotFound'}]}))
assert.deepEqual(removed.ledger,[uri])
assert.deepEqual(removed.snapshot.rows,[])
assert.deepEqual(replay(offline,{previous:{...removed.snapshot,ledger:removed.ledger}}).snapshot.rows,[])
for(const patch of [{subject:post.subject.slice(0,-1)},{text:' '},{text:'a'.repeat(1001)},{createdAt:'2099-01-01T00:00:00Z'}]){
  assert.deepEqual(replay(fixture({reply:[200,{...record,value:{...value,...patch}}]})).snapshot.rows,[])
}
assert.deepEqual(replay(fixture({server:'https://127.0.0.1'})).snapshot.rows,[])
for(const filter of [{blocked:new Set([did])},{hidden:new Set([uri])}]){
  const calls=[]
  for(const read of [fixture({calls}),offline]){
    const result=replay(read,filter)
    assert.ok(!result.html.includes(did))
    assert.deepEqual(result.snapshot.rows,[])
  }
  assert.deepEqual(calls,['constellation.microcosm.blue','constellation.microcosm.blue'])
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:800}})
  const requests=[]
  page.on('request',req=>requests.push(req.url()))
  await page.setContent(first.html)
  assert.equal(await page.locator('article p').textContent(),value.text)
  assert.equal(await page.locator('img,script').count(),0)
  for(const filter of ['none','invert(1) hue-rotate(180deg)']){
    await page.evaluate(f=>document.documentElement.style.filter=f,filter)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=375))
  }
  assert.deepEqual(requests,[])
}finally{await browser.close()}
console.log('PASS static reader, pagination, reconciliation, outages, moderation and 375px no-JS reading')
