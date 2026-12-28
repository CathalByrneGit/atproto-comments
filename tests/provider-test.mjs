import assert from 'node:assert/strict'
import {build,discover,checkParent} from '../src/reader.mjs'
import {identity,collection} from '../src/render.mjs'
import {didSource,httpsHost} from '../src/handle.mjs'
import post from '../examples/oauth/subject.json' with {type:'json'}

const handle='alice.example.org',did='did:web:id.example.org'
const pds='records.example.org',issuer='login.example.org'
const rkey='3mukckkmwhu2u',uri='at://'+did+'/'+collection+'/'+rkey
const cid='bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const value={$type:collection,subject:post.subject,createdAt:'2026-01-01T00:00:00Z',text:'Question'}
const other='did:plc:abcdefghijklmnopqrstuvwx'
const replyUri='at://'+other+'/'+collection+'/'+rkey
function read(host,path){
  if(path==='/resolve-handle'&&host===handle)return [200,{did}]
  if(host==='id.example.org'&&path==='/.well-known/did.json')return [200,{
    id:did,alsoKnownAs:['at://'+handle],
    service:[{id:did+'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:'https://'+pds}]}]
  if(host===pds&&path==='/.well-known/oauth-protected-resource')return [200,{resource:'https://'+pds,authorization_servers:['https://'+issuer]}]
  if(host===issuer&&path==='/.well-known/oauth-authorization-server')return [200,{issuer:'https://'+issuer}]
  if(host==='constellation.microcosm.blue')return [200,{records:[{did:other,collection,rkey},{did,collection,rkey}]}]
  if(host==='plc.directory'&&path==='/'+other)return [200,{id:other,service:[{id:'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:'https://another.example.com'}]}]
  if(path==='/xrpc/com.atproto.repo.getRecord'){
    if(host===pds)return [200,{uri,cid,value}]
    if(host==='another.example.com')return [200,{uri:replyUri,cid,value:{...value,text:'Answer',parent:{uri,cid}}}]
  }
  throw Error('Unexpected public lookup')
}
assert.deepEqual(discover(handle,read),{handle,did,pds,issuer})
assert.throws(()=>discover(handle,(host,path)=>path.includes('authorization-server')?[200,{issuer:'https://wrong.example.org'}]:read(host,path)))
assert.throws(()=>discover('other.example.org',(host,path)=>path==='/resolve-handle'?[200,{did}]:read(host,path)))
assert.deepEqual(checkParent(uri,post.subject,new Set(),new Set(),read),{uri,cid})
assert.equal(checkParent(uri,post.subject,new Set([did]),new Set(),read),null)
const result=build({subject:post.subject,read})
assert.equal(result.snapshot.rows.length,2)
assert.equal(result.snapshot.rows[0].handle,handle)
assert(result.html.includes('Reply to @'+handle))
assert.deepEqual(build({subject:post.subject,read,blocked:new Set([did])}).snapshot.rows,[])
for(const endpoint of ['http://example.org','https://127.0.0.1','https://[::1]','https://local.test','https://a.example.org:8888','https://user@a.example.org','https://a.example.org/path']){
  assert.equal(httpsHost(endpoint),undefined)
}
for(const bad of ['did:web:example.org:foo','did:web:127.0.0.1','did:web:localhost','did:web:abc.example.org@evil.com']){
  assert.equal(didSource(bad),undefined)
  assert.equal(identity('at://'+bad+'/'+collection+'/'+rkey),undefined)
}
console.log('PASS self-hosted did:web, cross-provider replies, issuer checks and URL restrictions')
