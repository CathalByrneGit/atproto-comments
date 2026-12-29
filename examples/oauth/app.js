import {ready,created,resume} from './trial.js'
import {BrowserOAuthClient} from '@atproto/oauth-client-browser'
import schema from '../../src/comment.json'
import meta from './oauth-client-metadata.json'
const $ = id=>document.getElementById(id)
import post from './subject.json' with {type:'json'}
const {subject}=post
const collection=schema.id, scope=meta.scope
const say=s=>$('status').textContent=s
$('subject').textContent=subject
$('example').textContent='Test reader\nA plain text comment. <b>This stays text.</b>'
$('draft').value=sessionStorage.getItem('draft')||''
$('draft').oninput=()=>sessionStorage.setItem('draft',$('draft').value)
$('check').onclick=async()=>{
  const params=new URLSearchParams({subject,source:collection+':subject',limit:16})
  try{
    const r=await fetch('https://constellation.microcosm.blue/xrpc/blue.microcosm.links.getBacklinks?'+params,{credentials:'omit',signal:AbortSignal.timeout(6000)})
    if(!r.ok) throw Error()
    $('links').textContent='Unverified candidates (first page)\n'+(await r.json()).records.slice(0,16).map(x=>'at://'+x.did+'/'+x.collection+'/'+x.rkey).join('\n')
  }catch{say('Index unavailable. Try again later.')}
}
async function start(){
  const local=location.hostname==='127.0.0.1'
  const clientId=local?'http://localhost?'+new URLSearchParams({redirect_uri:location.origin+'/',scope}):meta.client_id
  const client=await BrowserOAuthClient.load({clientId,handleResolver:'https://eurosky.social'})
  $('login').onclick=()=>{
    if(local)sessionStorage.setItem('trialHandle',$('account').value.trim().toLowerCase().replace(/^@/,''))
    return client.signInRedirect($('account').value.trim(),{scope}).catch(e=>say(e.message))
  }
  const denied=new URLSearchParams(location.hash.slice(1)).get('error')==='access_denied'
  const session=(await client.init().catch(()=>{
    history.replaceState(null,'',location.pathname)
    throw Error(denied?'Access denied. Start a fresh sign-in.':'Session unavailable. Start a fresh sign-in.')
  }))?.session
  if(local)resume(!session)
  if(!session)return say('Signed out.')
  $('logout').disabled=false
  $('logout').onclick=async()=>{await session.signOut();location.reload()}
  const granted=(await session.getTokenInfo()).scope.split(' ').sort().join(' ')
  if(granted!==scope || scope!=='atproto repo:'+collection+'?action=create')return say('Permission mismatch. Sign out.')
  say('Signed in as '+session.did)
  if(local && !await ready(session,scope,collection))return
  $('publish').disabled=false
  $('publish').onclick=async()=>{
    const text=$('draft').value.trim()
    if(!text||new TextEncoder().encode(text).length>4096||[...new Intl.Segmenter().segment(text)].length>1000)return say('Enter 1–1,000 characters, up to 4,096 bytes.')
    $('publish').disabled=true
    const record={$type:collection,subject,text,createdAt:new Date().toISOString()}
    try{
      const r=await session.fetchHandler('/xrpc/com.atproto.repo.createRecord',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({repo:session.did,collection,record}),redirect:'error',signal:AbortSignal.timeout(12000)})
      if(!r.ok)throw Error('HTTP '+r.status)
      const {uri,cid}=await r.json()
      sessionStorage.removeItem('draft')
      $('draft').value=''
      say('Created '+uri+' · '+cid)
      if(local)created(uri,cid,session.did,record)
    }catch(e){say('Check your repository before retrying. Draft kept. Reload to sign in again. '+e.message)}
  }
}
start().catch(e=>say('Sign-in failed. '+e.message))
