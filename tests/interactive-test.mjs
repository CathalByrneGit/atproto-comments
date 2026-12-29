import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {makeWidget} from '../examples/browser/build.mjs'
import {createHash} from 'node:crypto'
import {identity,render,collection} from '../src/render.mjs'
import meta from '../examples/oauth/oauth-client-metadata.json' with {type:'json'}
import {build} from '../src/reader.mjs'
import {inject} from '../examples/litedown/integrate.mjs'
import post from '../examples/oauth/subject.json' with {type:'json'}

const {subject}=post
const did='did:plc:abcdefghijklmnopqrstuvwx', handle='reader.eurosky.social'
const rkey='3mukckkmwhu2u', uri='at://'+did+'/'+collection+'/'+rkey
const cid='bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const value={$type:collection,subject,text:'Question?',createdAt:'2026-01-01T00:00:00Z'}
const root={uri,cid,value,handle,verifiedAt:Date.now()}
const reply={...root,uri:uri.slice(0,-1)+'v',value:{...value,text:'Answer',parent:{uri,cid}}}
const nested={...root,uri:uri.slice(0,-1)+'w',value:{...value,text:'Follow up',parent:{uri:reply.uri,cid}}}
const empty=new Set()
const html=(rows,hidden=empty)=>render(rows,subject,empty,hidden)
assert(html([nested,reply,root]).includes('Follow up'))
assert.equal(html([nested,reply,root],new Set([uri])),'')
assert.equal(html([reply,{...root,cid:cid.slice(0,-1)+'b'}]).includes('Answer'),false)
assert.equal(html([reply,{...root,value:{...value,subject:subject+'different/'}}]),'')
assert.equal(html([reply,{...root,value:{...value,parent:{uri:reply.uri,cid}}}]),'')
const issuer='https://auth.example.org',pds='https://data.example.org'
for(const match of [true,false]){
  const snapshot=build({subject:post.subject,read:(host,path)=>{
    if(host==='plc.directory')return [200,{id:did,alsoKnownAs:['at://'+handle],service:[{type:'AtprotoPersonalDataServer',id:'#atproto_pds',serviceEndpoint:pds}]}]
    if(path.endsWith('getBacklinks'))return [200,{records:[{did,rkey,collection}]}]
    if(path==='/resolve-handle')return [200,{did:match?did:'wrong'}]
    return [200,root]
  }}).snapshot
  assert.equal(!!snapshot.rows[0].handle,match)
}
const live=process.argv.includes('--browser')
const origin=live?new URL(subject).origin:'http://127.0.0.1:41234',path=new URL(subject).pathname
const pageHtml=inject('<html><head><meta name="viewport" content="width=device-width"><body><footer></footer><script src="/interactive.js"></script></body></html>',subject,{version:1,subject,rows:[root]},empty,empty)
const dir=mkdtempSync('.reader/mock-browser-')
if(live){
  mkdirSync(dir+path,{recursive:true})
  writeFileSync(dir+path+'index.html',pageHtml)
  const metadata=await makeWidget({root:dir,state:dir,origin,providers:['data.example.org','auth.example.org']})
  assert.deepEqual(metadata.redirect_uris,[subject])
  assert.equal(metadata.scope,meta.scope)
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  for(const scenario of [...(live?['offline','hide','block','delete','unsafe','conversation','lost','missingWrite','conflict','unknown']:['closed']),'closing','denied','missing','broader','expired','rejected','normal']){
    const page=await browser.newPage({viewport:{width:375,height:812}})
    page.setDefaultTimeout(4500)
    let par,writes=0,changed=scenario==='normal',checks=0,refreshes=0,exchanges=0
    let mode=scenario,submitted,oauthLoads=0,firstPost
    const uncertain=['lost','missingWrite','conflict','unknown'].includes(scenario)
    if(mode==='expired')await page.clock.install()
    page.on('pageerror',err=>console.log(err.message))
    await page.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url()),p=u.pathname
      const respond=json=>route.fulfill({json,headers:{'access-control-allow-origin':'*'}})
      if(live){
        if(u.origin===origin){
          assert.equal(req.method(),'GET')
          if(p==='/comment-policy.json'){
            const id=mode==='block'?did:uri
            const excluded=['hide','block'].includes(mode)?[createHash('sha256').update(id).digest('hex')]:[]
            return respond({version:1,policy:mode==='closing'&&exchanges?'closed':'open',collection,excluded})
          }
          if(p.startsWith('/comments-oauth-'))oauthLoads++
          if(p.startsWith('/comments-')||p==='/comments.js'||p==='/oauth-client-metadata.json')return route.fulfill({path:dir+p})
          return route.fulfill({path:dir+path+'index.html'})
        }
        if(p.endsWith('getBacklinks')){
          if(mode==='offline')return route.abort()
          if(mode==='conversation')return respond({records:[]})
          return respond({records:[{did,rkey,collection},{did,rkey,collection}]})
        }
        if(p.endsWith('resolveHandle'))return respond({did})
        if(p.endsWith('getRecord')){
          if(mode==='offline')return route.abort()
          if(mode==='delete')return route.fulfill({status:404,json:{error:'RecordNotFound'},headers:{'access-control-allow-origin':'*'}})
          if(mode==='unsafe')return respond({...root,value:{...value,text:'<img src=x onerror=alert(1)>'}})
          if(mode==='conversation'){
            const item=[firstPost,submitted].find(item=>item&&item.rkey===u.searchParams.get('rkey'))
            if(item)return respond({uri:item.uri,cid,value:item.record})
            return route.fulfill({status:404,json:{error:'RecordNotFound'},headers:{'access-control-allow-origin':'*'}})
          }
          if(submitted&&u.searchParams.get('rkey')===submitted.rkey){
            checks++
            if(mode==='unknown')return route.abort()
            if(mode==='missingWrite'&&writes===1)return route.fulfill({status:404,json:{error:'RecordNotFound'},headers:{'access-control-allow-origin':'*'}})
            const value=mode==='conflict'?{...submitted.record,text:'Unrelated'}:submitted.record
            return respond({...reply,uri:submitted.uri,value})
          }
          return respond({...root,cid:changed&&exchanges?'bafyreia'+'b'.repeat(50)+'a':cid})
        }
      }
      if(u.origin===origin){
        if(p==='/interactive.js')return route.fulfill({body:readFileSync('.reader/interactive.js'),contentType:'application/javascript'})
        if(req.method()==='POST'){
          if(req.headers()['x-comment-policy'])return respond({policy:mode==='closing'?'closed':'open'})
          if(req.headers()['x-report-uri']){
            assert.equal(req.headers()['x-report-uri'],uri)
            assert.equal(req.headers()['x-report-cid'],cid)
            return respond({})
          }
          if(req.headers()['x-sign-in-handle'])return respond({did,handle,issuer:new URL(issuer).hostname,pds:new URL(pds).hostname})
          if(req.headers()['x-check-parent'])return respond({uri,cid:changed?'changed':cid})
          checks++
          assert.equal(req.headers()['x-record-uri'],submitted.uri)
          return respond({html:html([root,reply]),found:true,incomplete:false})
        }
        return route.fulfill({body:mode==='closed'?pageHtml.replace('data-policy="open"','data-policy="closed"'):pageHtml,contentType:'text/html'})
      }

      if(u.hostname==='plc.directory')return respond({id:did,alsoKnownAs:['at://'+handle],service:[{id:'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:pds}]})
      if(p.endsWith('/oauth-protected-resource'))return respond({resource:pds,authorization_servers:[issuer]})
      if(p.endsWith('/oauth-authorization-server'))return respond({issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',pushed_authorization_request_endpoint:issuer+'/par',response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],dpop_signing_alg_values_supported:['ES256'],authorization_response_iss_parameter_supported:true,require_pushed_authorization_requests:true,client_id_metadata_document_supported:true,response_modes_supported:['fragment','query'],scopes_supported:['atproto']})
      if(p==='/par'){
        par=new URLSearchParams(req.postData())
        assert.equal(par.get('scope'),meta.scope)
        assert.equal(par.get('redirect_uri'),origin+path)
        return respond({request_uri:'urn:ietf:params:oauth:request_uri:fixture',expires_in:90})
      }
      if(p==='/authorize'){
        const url=origin+path+'#'+new URLSearchParams({iss:issuer,state:par.get('state'),...(mode==='denied'?{error:'access_denied'}:{code:'test-code'})})
        return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(url)+')</script>'})
      }
      if(p==='/token'){
        if(new URLSearchParams(req.postData()).get('grant_type')==='refresh_token'){
          refreshes++
          return route.fulfill({status:400,json:{error:'invalid_grant'},headers:{'access-control-allow-origin':'*'}})
        }
        exchanges++
        const scope=mode==='missing'?'atproto':mode==='broader'?meta.scope+' repo:app.bsky.feed.post?action=create':meta.scope
        return respond({sub:did,scope,token_type:'DPoP',access_token:'dummy',refresh_token:'dummy-refresh',expires_in:300})
      }
      if(p.endsWith('listRecords'))return respond({records:mode==='conversation'?[]:[root]})
      if(p.endsWith('getRecord'))return respond({...root,cid:changed?'changed':cid})
      if(p.endsWith('createRecord')){
        assert.equal(u.origin,pds)
        writes++
        if(mode==='rejected')return route.fulfill({status:401,json:{error:'ExpiredToken'},headers:{'access-control-allow-origin':'*'}})
        const {rkey,record}=req.postDataJSON()
        const created='at://'+did+'/'+collection+'/'+rkey
        assert.equal(identity(created)?.rkey,rkey)
        if(mode==='conversation'){
          const item={uri:created,rkey,record}
          if(firstPost){
            assert.notEqual(created,firstPost.uri)
            assert.deepEqual(record.parent,{uri:firstPost.uri,cid})
            submitted=item
          }else{
            assert.equal(record.parent,undefined)
            firstPost=item
          }
          return respond({uri:created,cid})
        }
        if(submitted)assert.deepEqual({rkey,record,uri:created},submitted)
        submitted={rkey,record,uri:created}
        assert.deepEqual(record.parent,{uri,cid})
        assert.equal(record.text,'Answer')
        assert.equal(record.subject,subject)
        if(uncertain&&writes===1)return route.abort()
        return respond({uri:created,cid})
      }
      return route.abort()
    })
    await page.goto(origin+path+'index.html')
    if(live){
      await page.waitForFunction(()=>document.querySelector('#check')?.disabled===false)
      assert.equal(oauthLoads,0)
      if(['offline','hide','block','delete','unsafe'].includes(mode)){
        assert.equal(await page.locator('#comment-list article').count(),['offline','unsafe'].includes(mode)?1:0)
        if(mode==='offline')assert.match(await page.locator('#updates').innerText(),/previous discussion/)
        if(mode==='unsafe'){
          assert.equal(await page.locator('#comment-list img').count(),0)
          assert.match(await page.locator('#comment-list p').innerText(),/<img/)
        }
        assert.equal(writes,0)
        await page.close()
        continue
      }
    }
    assert(!(await page.locator('body').innerText()).includes(did))
    await page.evaluate(key=>sessionStorage.setItem(key,'Answer'),'draft:'+path+':'+uri)
    async function login(){
      if(mode==='conversation')await page.click('#login')
      else await page.getByRole('button',{name:'Reply',exact:true}).click()
      await page.fill('#account',handle)
      await page.click('#signin button')
      await page.click('#continue')
    }
    if(mode==='closed'){
      await page.getByRole('button',{name:'Report',exact:true}).click()
      await page.getByText('Reported to site owner').waitFor()
      assert.equal(await page.getByRole('button',{name:'Reply'}).count(),0)
      assert.equal(await page.isVisible('#login'),false)
      await page.close()
      continue
    }
    await login()
    if(['denied','missing','broader'].includes(mode)){
      await page.locator('#status').filter({hasText:mode==='denied'?/cancelled/:/Permission mismatch|Could not verify/}).waitFor()
      assert.equal(writes,0)
      assert.equal(exchanges,mode==='denied'?0:1)
      assert.equal(await page.isVisible('#publish'),false)
      assert.equal(await page.locator('#comment-list article').count(),1)
      assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),'draft:'+path+':'+uri),'Answer')
      assert.equal(new URL(page.url()).hash,'')
      await page.close()
      continue
    }
    try{await page.fill('#draft','Answer')}catch(e){console.log(await page.locator('#status').textContent());throw e}
    if(live)assert(oauthLoads>0)
    if(mode==='conversation'){
      await page.fill('#draft','First comment')
      await page.click('#publish')
      await page.getByText('First comment',{exact:true}).waitFor()
      await page.getByRole('button',{name:'Reply',exact:true}).click()
      await page.locator('#comment-list article + #compose-box textarea:visible').waitFor()
      await page.fill('#draft','Threaded response')
      await page.click('#check')
      await page.locator('#check:enabled').waitFor()
      assert.equal(await page.inputValue('#comment-list article + #compose-box textarea'),'Threaded response')
      await page.click('#cancel')
      assert.equal(await page.locator('#compose-home #compose-box').count(),1)
      await page.getByRole('button',{name:'Reply',exact:true}).click()
      assert.equal(await page.inputValue('#draft'),'Threaded response')
      await page.click('#publish')
      await page.locator('.reply p').waitFor()
      await page.reload()
      await page.locator('.reply p').waitFor()
      assert.equal(await page.locator('#comment-list article').count(),2)
      await page.locator('#logout:visible').waitFor()
      await page.locator('article.reply button').first().click()
      await page.locator('article.reply + #compose-box textarea:visible').waitFor()
      await page.fill('#draft','Nested draft')
      await page.locator('article:not(.reply) button').first().click()
      assert.equal(await page.locator('article + #compose-box + article.reply').count(),1)
      assert.equal(await page.inputValue('#draft'),'')
      await page.locator('article.reply button').first().click()
      assert.equal(await page.inputValue('#draft'),'Nested draft')
      assert.equal(await page.locator('#compose-box').count(),1)
      assert.equal(writes,2)
      await page.close()
      continue
    }
    if(uncertain){
      await page.click('#publish')
      if(mode==='missingWrite'){
        await page.locator('#retry:visible').waitFor()
        await page.reload()
        await page.locator('#retry:visible').waitFor()
        assert.equal(writes,1)
        await page.click('#retry')
      }
      if(mode==='conflict'||mode==='unknown'){
        await page.locator('#verify:visible').waitFor()
        assert.equal(await page.isVisible('#retry'),false)
        await page.click('#verify')
        assert.equal(await page.isVisible('#publish'),false)
        assert.equal(writes,1)
      }else{
        await page.locator('.reply p').waitFor()
        assert.equal(writes,mode==='lost'?1:2)
        assert.equal(await page.locator('.reply').count(),1)
      }
      await page.close()
      continue
    }
    if(mode==='closing'){
      await page.click('#publish')
      await page.getByText('This discussion is closed.').waitFor()
      assert.equal(writes,0)
      assert.equal(await page.isVisible('#publish'),false)
      await page.close()
      continue
    }
    if(mode==='expired'||mode==='rejected'){
      if(mode==='expired')await page.clock.setFixedTime(new Date(Date.now()+3600000))
      await page.click('#publish')
      await page.getByText(/Session expired/).waitFor()
      assert.equal(writes,mode==='expired'?0:1)
      if(mode==='expired')assert.equal(refreshes,1)
      assert.equal(await page.isVisible('#publish'),false)
      mode='normal'
      await login()
      await page.locator('#draft:visible').waitFor()
      assert.equal(await page.inputValue('#draft'),'Answer')
      assert.equal(writes,scenario==='expired'?0:1)
      await page.close()
      continue
    }
    await page.click('#publish')
    await page.getByText(/Cannot verify this comment/).waitFor()
    assert.equal(writes,0)
    changed=false
    await page.click('#publish')
    await page.locator('.reply p').waitFor()
    assert.equal(writes,1)
    assert.equal(checks,1)
    await page.click('#logout')
    await page.locator('#login:visible').waitFor()
    await page.close()
  }
  console.log('PASS consent denial, insufficient and excessive grants, refresh failure, 401 and draft recovery')
  console.log('PASS handle verification, threads, simulated OAuth, changed parent, reply creation and refresh')
  if(live)console.log('PASS HTTPS widget, deferred OAuth, lost responses, retry after reload, conflicts, outages, deletion and filters')
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}
