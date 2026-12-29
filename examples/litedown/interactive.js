import {browserClient} from '../browser/client.mjs'
import {makeAttempt,checkAttempt,sendAttempt} from '../browser/submission.mjs'
import {validHandle,alias,didSource,repository,httpsHost} from '../../src/handle.mjs'
import meta from '../oauth/oauth-client-metadata.json'
import schema from '../../src/comment.json'
import post from '../oauth/subject.json'

const section=document.querySelector('#discussion')
const subject=section.dataset.subject
let closed=section.dataset.policy==='closed'
const collection=schema.id
const scope='atproto repo:'+collection+'?action=create'
const path=new URL(subject).pathname
const live=typeof STATIC_WIDGET!=='undefined'?browserClient({...STATIC_WIDGET,subject}):null
if(path!==location.pathname.replace(/index\.html$/,'')||scope!==meta.scope)throw Error('Unexpected configuration')
if(live){
  const expected=new URL(live.clientId).origin
  const allowed=live.loopback?location.hostname==='127.0.0.1':location.origin===expected
  if(window.top!==window||!allowed||subject!==expected+path)throw Error('Unexpected widget origin')
}else if(location.hostname!=='127.0.0.1')throw Error('Unexpected preview origin')
const $=id=>section.querySelector('#'+id)
section.insertAdjacentHTML('beforeend',`
<div class="composer">
<button id="check">Check for new comments</button>
<button id="login" class="primary">Sign in with AT Protocol</button>
<button id="logout" hidden>Sign out</button>
<p class="note">${live?'Live updates contact Microcosm, the identity directory, Bluesky and supported account servers. Your browser shares your IP with the services it contacts.':'Checking shares this post URL and your IP with Microcosm. Your handle tells us where to sign you in. Only use an authorized test account.'}</p>
<p role="status" id="updates" class="note"></p>
<div id="compose-home"><div id="compose-box">
<div id="target" hidden><span></span> <button id="cancel">Cancel reply</button></div>
<form id="signin" hidden>
<label>AT Protocol handle <input id="account" required autocomplete="username" placeholder="you.example.com"></label>
<button class="primary">Find my provider</button>
</form>
<div id="provider" hidden><span></span> <button id="continue" class="primary">Continue to sign in</button></div>
<p role="status" id="status"></p>
<div id="recovery" hidden>
<p id="saved-text" dir="auto"></p>
<button id="verify">Check submission</button>
<button id="retry" hidden>Retry same submission</button>
</div>
<div id="editor" hidden>
<label><span id="compose-label">Public comment</span><textarea id="draft" rows="4" placeholder="Write a comment…"></textarea></label>
<p class="note">Publishing creates a public record linked to your account. Anyone can copy it. You cannot edit or delete it here. Publishing also checks for new comments.</p>
<button id="publish" class="primary">Publish publicly</button>
</div></div></div></div>`)
function showPolicy(policy){
  closed=policy==='closed'
  if(closed){
    for(const id of ['editor','login','signin','provider','target'])$(id).hidden=true
    $('updates').textContent='This discussion is closed.'
  }
}
showPolicy(section.dataset.policy)
const say=message=>$('status').textContent=message
const replyKey='reply:'+path
let parent, signedIn=false, trialTaken=false, lockPrefix='', attempt
const draft=()=>'draft:'+path+':'+(parent?.uri||'root')
const lock=()=>lockPrefix+':'+(parent?.uri||'root')
function select(article){
  parent=article?{uri:article.dataset.uri,cid:article.dataset.cid}:undefined
  if(parent)sessionStorage.setItem(replyKey,JSON.stringify(parent))
  else sessionStorage.removeItem(replyKey)
  const box=$('compose-box')
  if(article&&!closed)article.after(box)
  else $('compose-home').append(box)
  for(const button of $('comment-list').querySelectorAll('button[aria-controls="compose-box"]')){
    button.setAttribute('aria-expanded',String(button.parentElement===article))
  }
  $('compose-label').textContent=parent?'Public reply':'Public comment'
  $('draft').placeholder=parent?'Write a reply…':'Write a comment…'
  $('target').hidden=closed||!parent
  $('target').querySelector('span').textContent=article?'Replying to '+article.querySelector('bdi').textContent:''
  $('draft').value=sessionStorage.getItem(draft())||''
  $('publish').textContent=parent?'Publish reply publicly':'Publish publicly'
  const locked=signedIn&&sessionStorage.getItem(lock())
  $('editor').hidden=closed||!signedIn||!!attempt||!!locked||(!parent&&trialTaken)
  if(signedIn&&!closed){
    $('publish').disabled=false
    $('updates').textContent=locked?'Already submitted here. Check your repository before trying again.':
      !parent&&trialTaken?'The trial collection already has a record. You can reply, but a repeat test comment is disabled.':''
  }
}
function attachReplies(){
  const saved=JSON.parse(sessionStorage.getItem(replyKey)||'null')
  let selected
  for(const article of $('comment-list').querySelectorAll('article[data-uri]')){
    const button=document.createElement('button')
    button.className='reply-action'
    button.textContent='Reply'
    button.setAttribute('aria-controls','compose-box')
    button.onclick=()=>{
      if(attempt)return say('Check the pending submission before starting another reply.')
      select(article)
      if(!signedIn){$('signin').hidden=false;$('account').focus()}
      else if(!$('editor').hidden)$('draft').focus()
    }
    const report=document.createElement('button')
    report.className='reply-action'
    report.textContent='Report'
    report.onclick=async()=>{
      report.disabled=true
      try{
        const response=await fetch(path,{method:'POST',credentials:'omit',redirect:'error',headers:{
          'X-Comment-Check':'1','X-Report-URI':article.dataset.uri,'X-Report-CID':article.dataset.cid
        }})
        if(!response.ok)throw Error()
        report.textContent='Reported to site owner'
      }catch{report.disabled=false;report.textContent='Retry report'}
    }
    if(!closed)article.append(button)
    if(!live)article.append(report)
    else{
      const contact=document.createElement('a')
      contact.href='/privacy.html'
      contact.textContent='How to report'
      contact.className='note'
      article.append(contact)
    }
    if(saved?.uri===article.dataset.uri&&saved.cid===article.dataset.cid)selected=article
  }
  select(selected)
  if(saved&&!selected)say('That comment changed or is unavailable. Select a current comment to reply.')
}
if(!live)attachReplies()
$('cancel').onclick=()=>{
  const trigger=$('comment-list').querySelector('button[aria-expanded="true"]')
  $('signin').hidden=$('provider').hidden=true
  select()
  trigger?.focus()
}
$('draft').oninput=()=>sessionStorage.setItem(draft(),$('draft').value)
const pending='pending:'+path
async function refresh(){
  $('check').disabled=true
  $('updates').textContent='Checking public records…'
  const receipt=sessionStorage.getItem(pending)
  try{
    let result
    if(live)result=await live.refresh(receipt)
    else{
      const headers={'X-Comment-Check':'1'}
      if(receipt)headers['X-Record-URI']=receipt
      const response=await fetch(path,{method:'POST',headers,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(68000)})
      if(!response.ok)throw Error()
      result=await response.json()
    }
    const {html,incomplete,found,policy}=result
    if(live&&policy!=='open'){
      showPolicy('closed')
      $('compose-home').append($('compose-box'))
      $('comment-list').textContent='The moderation policy changed. Reload this page.'
      return
    }
    if(live&&result.keep)throw Error()
    if(policy&&closed!==(policy==='closed')){location.reload();return}
    // Both paths use the shared renderer to validate and escape remote records.
    // Keep the one editor and its event handlers alive across list replacement.
    $('compose-home').append($('compose-box'))
    $('comment-list').innerHTML=html||(incomplete?'<p>No verified comments available.</p>':'<p>No comments yet.</p>')
    attachReplies()
    if(found){
      sessionStorage.removeItem(pending)
      if(live&&signedIn){
        for(const key of Object.keys(sessionStorage)){
          if(key.startsWith(lockPrefix+':')&&sessionStorage.getItem(key)===receipt)sessionStorage.removeItem(key)
        }
        select()
      }
    }
    $('updates').textContent=closed?'This discussion is closed.':receipt&&!found?'Published to your account. Awaiting verification or moderation.':
      incomplete?'Some sources were unavailable. Results may be incomplete.':'Comments are up to date.'
  }catch{
    $('updates').textContent=$('comment-list').querySelector('article')
      ?'Could not refresh. The previous discussion is still shown.'
      :'Could not load comments. Use Check for new comments to retry.'
  }
  finally{$('check').disabled=false}
}
$('check').onclick=refresh
$('login').onclick=()=>{$('provider').hidden=true;$('signin').hidden=false;$('account').focus()}
const key=live?'widget:account':'account:'+path
let accountInfo=JSON.parse(sessionStorage.getItem(key)||'null')
let client
const load=()=>client??=import('../browser/oauth.mjs').then(({BrowserOAuthClient})=>BrowserOAuthClient.load({
  clientId:live&&!live.loopback?live.clientId:'http://localhost?'+new URLSearchParams({redirect_uri:location.origin+path,scope}),
  handleResolver:{resolve:async handle=>handle===accountInfo.handle?accountInfo.did:null}
}))
async function discover(handle){
  if(live)return live.discover(handle)
  const response=await fetch(path,{method:'POST',credentials:'omit',redirect:'error',headers:{
    'X-Comment-Check':'1','X-Sign-In-Handle':handle
  },signal:AbortSignal.timeout(26000)})
  if(!response.ok)throw Error()
  return response.json()
}
$('signin').onsubmit=async event=>{
  event.preventDefault()
  const handle=$('account').value.trim().toLowerCase().replace(/^@/,'')
  if(!validHandle(handle))return say('Enter your full AT Protocol handle.')
  say('Finding your sign-in provider…')
  $('provider').hidden=true
  try{
    const info=await discover(handle)
    if(info.handle!==handle||!didSource(info.did)||!validHandle(info.pds)||!validHandle(info.issuer))throw Error()
    say('')
    $('signin').hidden=true
    $('provider').hidden=false
    $('provider').querySelector('span').textContent='@'+handle+' signs in at '+info.issuer+'. '
    $('continue').onclick=()=>{
      sessionStorage.setItem(key,JSON.stringify(info))
      sessionStorage.setItem('begin:'+path,'1')
      // Reload with the narrow connection policy produced by discovery.
      location.replace(path+'?signin#discussion')
    }
  }catch{say('Could not verify this handle or find a compatible provider. Check the handle and try again.')}
}
async function begin(){
  sessionStorage.removeItem('begin:'+path)
  history.replaceState(null,'',path)
  say('Opening your provider…')
  try{await (await load()).signInRedirect(accountInfo.handle,{scope,redirect_uri:location.origin+path})}
  catch{sessionStorage.removeItem(key);say('Could not start sign-in with this provider.')}
}
async function read(url){
  const r=await fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)})
  if(!r.ok)throw Error()
  return r.json()
}
function requireLogin(message){
  signedIn=false
  $('recovery').hidden=true
  sessionStorage.removeItem(key)
  $('login').hidden=false
  $('editor').hidden=true
  $('publish').disabled=true
  say(message+' Your draft is kept in this tab. Sign in again to continue.')
}

const denied=new URLSearchParams(location.hash.slice(1)).get('error')==='access_denied'
async function restore(){
  const session=(await (await load()).init())?.session
  if(!session)return requireLogin(denied?'Sign-in cancelled.':'Session unavailable.')
  $('logout').hidden=false
  $('login').hidden=true
  $('logout').onclick=async()=>{
    $('publish').disabled=true
    try{await session.signOut();sessionStorage.removeItem(key);history.replaceState(null,'',path+'#discussion');location.reload()}
    catch{say('Sign-out failed. Try again.')}
  }
  const info=await session.getTokenInfo()
  const did=session.did,{handle,pds,issuer}=accountInfo
  const exactGrant=token=>token.sub===did&&token.scope?.split(' ').sort().join(' ')===scope&&
    httpsHost(token.aud)===pds&&httpsHost(token.iss)===issuer
  if(!exactGrant(info))return say('Permission mismatch. Publishing disabled. Sign out.')
  if(did!==accountInfo.did||!validHandle(handle))throw Error()
  const [host,documentPath]=didSource(did)
  const doc=await read('https://'+host+documentPath)
  if(alias(doc)!==handle||repository(doc,did)!==pds)throw Error()
  const current=await discover(handle)
  if(current.did!==did||current.pds!==pds||current.issuer!==issuer)throw Error()
  const account='Signed in as @'+handle+'. '
  say(account)
  section.scrollIntoView()
  lockPrefix='submitted:'+did+path
  if(subject===post.subject){
    const data=await read('https://'+pds+'/xrpc/com.atproto.repo.listRecords?'+new URLSearchParams({repo:did,collection,limit:1}))
    if(!Array.isArray(data.records))throw Error()
    trialTaken=!!(data.records.length||data.cursor)
  }
  const attemptKey='attempt:'+lockPrefix
  attempt=JSON.parse(sessionStorage.getItem(attemptKey)||'null')
  signedIn=true
  select([...section.querySelectorAll('article[data-uri]')].find(el=>parent&&el.dataset.uri===parent.uri&&el.dataset.cid===parent.cid))

  function unresolved(status){
    $('recovery').hidden=false
    $('editor').hidden=true
    $('saved-text').textContent=attempt.record.text
    $('retry').hidden=status!=='absent'||closed
    say(status==='absent'?'No record found. You can retry the same submission.':
      status==='conflict'?'A different record exists at this key. Check your account. Nothing was overwritten.':
      'Submission uncertain. Your draft is saved in this tab. Check again before retrying.')
  }
  async function confirmed(){
    const {uri,record}=attempt
    const target=record.parent?.uri||'root'
    sessionStorage.setItem(pending,uri)
    sessionStorage.setItem(lockPrefix+':'+target,uri)
    sessionStorage.removeItem('draft:'+path+':'+target)
    sessionStorage.removeItem(replyKey)
    sessionStorage.removeItem(attemptKey)
    attempt=undefined
    $('recovery').hidden=true
    if(subject===post.subject)trialTaken=true
    $('draft').value=''
    $('editor').hidden=true
    say(account+'Published.')
    await refresh()
  }
  async function reconcile(){
    const status=await checkAttempt(attempt,did,subject,pds).catch(()=>'unknown')
    if(status==='confirmed')await confirmed()
    else unresolved(status)
    return status
  }
  let busy=false
  async function submit(action){
    if(busy||!signedIn||$('check').disabled)return
    if(action==='new'&&(attempt||closed||sessionStorage.getItem(lock())))return
    if(action!=='new'&&!attempt)return
    const text=attempt?.record.text??$('draft').value.trim()
    if(!text||new TextEncoder().encode(text).length>4096||[...new Intl.Segmenter().segment(text)].length>1000)return say('Enter 1–1,000 characters, up to 4,096 bytes.')
    const reply=attempt?attempt.record.parent:parent
    const controls=section.querySelectorAll('button,textarea')
    busy=true
    controls.forEach(el=>el.disabled=true)
    const record=attempt?.record??{$type:collection,subject,text,createdAt:new Date().toISOString()}
    let dispatched=false
    try{
      if(action==='verify')return await reconcile()
      if(closed)return
      if(action==='retry'&&await reconcile()!=='absent')return
      if(live){
        const result=reply?await live.refresh():await live.policy()
        if(result.policy!=='open'){showPolicy('closed');return}
        if(reply){
          if(!result.visible.some(item=>!item.stale&&item.uri===reply.uri&&item.cid===reply.cid))throw Error('Parent changed')
          record.parent=reply
        }
      }else{
        const policyCheck=await fetch(path,{method:'POST',credentials:'omit',redirect:'error',
          headers:{'X-Comment-Check':'1','X-Comment-Policy':'1'},signal:AbortSignal.timeout(6000)})
        if(!policyCheck.ok)throw Error()
        const {policy}=await policyCheck.json()
        if(!['open','manual','first'].includes(policy)){
          showPolicy('closed')
          return
        }
        if(reply){
          const check=await fetch(path,{method:'POST',credentials:'omit',redirect:'error',headers:{
            'X-Comment-Check':'1','X-Check-Parent':'1','X-Record-URI':reply.uri
          },signal:AbortSignal.timeout(15000)})
          if(!check.ok)throw Error()
          const current=await check.json()
          if(current?.uri!==reply.uri||current.cid!==reply.cid)throw Error('Parent changed')
          record.parent=reply
        }
      }
      // A failed refresh before dispatch is safe to retry after explicit sign-in.
      const currentToken=await session.getTokenInfo().catch(()=>null)
      if(!currentToken||currentToken.expired)return requireLogin('Session expired.')
      if(!exactGrant(currentToken)){
        signedIn=false
        $('editor').hidden=true
        return say('Permission mismatch. Publishing disabled. Sign out.')
      }
      const next=attempt??makeAttempt(did,record)
      sessionStorage.setItem(attemptKey,JSON.stringify(next))
      attempt=next
      dispatched=true
      const result=await sendAttempt(session,attempt,did,subject)
      if(result==='expired'){
        if(action==='new'){
          sessionStorage.removeItem(attemptKey)
          attempt=undefined
        }
        return requireLogin('Session expired.')
      }
      await confirmed()
    }catch{
      if(dispatched&&attempt)await reconcile()
      else say('Cannot verify this comment. Draft kept. Check for new comments.')
    }finally{
      busy=false
      controls.forEach(el=>el.disabled=false)
      $('publish').disabled=!signedIn||closed||!!attempt||!!sessionStorage.getItem(lock())
    }
  }
  if(parent)$('compose-box').scrollIntoView({block:'nearest'})
  $('publish').onclick=()=>submit('new')
  $('verify').onclick=()=>submit('verify')
  $('retry').onclick=()=>submit('retry')
  if(attempt)await submit('verify')

}
async function start(){
  if(accountInfo&&sessionStorage.getItem('begin:'+path))return begin()
  if(live){
    if(live.loopback){
      const warning=document.createElement('p')
      warning.textContent='Local test. Signing in is optional. Publishing writes a real public record.'
      section.prepend(warning)
    }
    await refresh()
    if(!$('comment-list').querySelector('.reply-action'))attachReplies()
  }
  if(accountInfo)await restore().catch(()=>{
    history.replaceState(null,'',path)
    requireLogin(denied?'Sign-in cancelled.':'Could not verify this session. Publishing disabled.')
  })
}
start().catch(()=>say('Could not start comments.'))
