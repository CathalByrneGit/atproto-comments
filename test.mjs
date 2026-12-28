import {chromium} from 'playwright-core'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {RepoPermission} from '@atproto/oauth-scopes'
import {Lexicons} from '@atproto/lexicon'
import schema from './comment.json' with {type:'json'}
import meta from './oauth-client-metadata.json' with {type:'json'}
const lex=new Lexicons([schema]), collection=schema.id
const permission=RepoPermission.fromString(meta.scope.split(' ')[1])
for(const action of ['create','update','delete'])assert.equal(permission.matches({collection,action}),action==='create')
assert(!permission.matches({collection:'app.bsky.feed.post',action:'create'}))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
const p=await browser.newPage({viewport:{width:375,height:812}})
p.setDefaultTimeout(4000)
p.on('pageerror',e=>console.log(e.message))
const origin=new URL(meta.client_id).origin, issuer='https://auth.example.com',did='did:plc:abcdefghijklmnopqrstuvwx'
let par,token,write
await p.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname
 const respond=json=>route.fulfill({json,headers:{'access-control-allow-origin':'*'}})
 if(u.href===meta.client_id)return respond(meta)
 if(u.origin===origin)return route.fulfill({path:path.endsWith('.js')?'bundle.js':'index.html'})
 if(path.endsWith('/oauth-protected-resource'))return respond({resource:issuer,authorization_servers:[issuer]})
 if(path.endsWith('/oauth-authorization-server'))return respond({issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',pushed_authorization_request_endpoint:issuer+'/par',response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],dpop_signing_alg_values_supported:['ES256'],authorization_response_iss_parameter_supported:true,require_pushed_authorization_requests:true,client_id_metadata_document_supported:true,response_modes_supported:['fragment','query'],scopes_supported:['atproto']})
 if(path==='/par'){
  par=req
  return respond({request_uri:'urn:ietf:params:oauth:request_uri:fixture',expires_in:90})
 }
 if(path==='/authorize'){
  const params=new URLSearchParams(par.postData())
  const url=params.get('redirect_uri')+'#'+new URLSearchParams({iss:issuer,state:params.get('state'),code:'test-code'})
  return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(url)+')</script>'})
 }
 if(path==='/token'){
  token=req
  return respond({sub:did,scope:meta.scope,token_type:'DPoP',access_token:'dummy',refresh_token:'dummy-refresh',expires_in:300})
 }
 if(u.hostname==='plc.directory')return respond({id:did,service:[{id:'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:issuer}]})
 if(path.endsWith('/com.atproto.repo.createRecord')){
  write=req
  return respond({uri:'at://'+did+'/'+collection+'/3mukckkmwhu2u',cid:'fixture'})
 }
 console.log('unexpected',path)
 return route.abort()
})
const status=()=>p.locator('#status').innerText()
await p.goto(origin+'/')
try{
await p.getByText('Signed out.').waitFor()
await p.fill('#account',issuer)
await p.click('#login')
await p.waitForSelector('#publish:enabled')
const params=new URLSearchParams(par.postData())
assert.equal(params.get('scope'),meta.scope)
assert.equal(params.get('code_challenge_method'),'S256')
assert.equal(createHash('sha256').update(new URLSearchParams(token.postData()).get('code_verifier')).digest('base64url'),params.get('code_challenge'))
const key=await p.evaluate(async()=>{
 const result=r=>new Promise(resolve=>r.onsuccess=()=>resolve(r.result))
 const db=await result(indexedDB.open('@atproto-oauth-client'))
 const [row]=await result(db.transaction('session').objectStore('session').getAll())
 const k=row.value.dpopKey.keyPair.privateKey
 return [k instanceof CryptoKey,k.type,k.extractable]
})
assert.deepEqual(key,[true,'private',false])
console.log('Stored key',key)
const text='<img src=x onerror=alert(1)>'
await p.fill('#draft',text)
await p.click('#publish')
await p.getByText(/^Created at:/).waitFor()
for(const req of [par,token,write])assert(req.headers().dpop)
assert.equal(write.headers().authorization,'DPoP dummy')
const body=write.postDataJSON()
assert.equal(body.repo,did)
assert.equal(body.collection,collection)
assert.equal(body.record.text,text)
assert(lex.validate(collection,body.record).success)
assert(!lex.validate(collection,{...body.record,text:'a'.repeat(1001)}).success)
assert.equal(await p.locator('article b').count(),0)
for(const filter of ['none','invert(1) hue-rotate(180deg)']){
 await p.evaluate(f=>document.documentElement.style.filter=f,filter)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
}
console.log('PASS simulated redirect, PKCE, DPoP, write, schema, permission boundaries and 375px layout')
}catch(e){console.log(await status());throw e}
}finally{await browser.close()}
const {render}=await import('./render.mjs')
const subject='https://example.org/post/'
const author='did:plc:abcdefghijklmnopqrstuvwx'
const row={uri:'at://'+author+'/'+collection+'/3mukckkmwhu2u',value:{$type:collection,subject,text:'<script>&',createdAt:'2026-01-01T00:00:00Z'}}
const empty=new Set()
const html=render([row,row],subject,empty,empty)
assert(html.includes('&lt;script&gt;&amp;')&&!html.includes('<script>'))
assert.equal(html.split('<article>').length,2)
assert.equal(render([row],subject,new Set([author]),empty),'')
assert.equal(render([row],subject,empty,new Set([row.uri])),'')
assert.equal(render([row],subject+'other',empty,empty),'')
console.log('PASS escaping, duplicate, block, hide and subject checks')
