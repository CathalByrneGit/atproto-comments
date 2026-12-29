import {BrowserOAuthClient} from '@atproto/oauth-client-browser'
import {validHandle,alias,repository,httpsHost} from '../../src/handle.mjs'

const metadata=STAGING_METADATA
const $=id=>document.getElementById(id)
const say=message=>$('status').textContent=message
const pds='https://eurosky.social'
const key='atproto-comments:staging:handle'
const params=new URLSearchParams(location.hash.slice(1))
const denied=params.get('error')==='access_denied'
const callback=params.has('code')||params.has('error')
const clear=()=>history.replaceState(null,'',metadata.client_uri)
async function get(url){
  const r=await fetch(url,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error()
  return r.json()
}
async function start(){
  if(window.top!==window||location.origin!==new URL(metadata.client_id).origin)throw Error()
  const client=await BrowserOAuthClient.load({clientId:metadata.client_id,handleResolver:pds})
  $('signin').onsubmit=async event=>{
    event.preventDefault()
    const handle=$('handle').value.trim().toLowerCase().replace(/^@/,'')
    if(!validHandle(handle))return say('Enter your full test handle.')
    sessionStorage.setItem(key,handle)
    $('signin').hidden=true
    say('Opening Eurosky…')
    try{await client.signInRedirect(handle,{scope:metadata.scope})}
    catch{sessionStorage.removeItem(key);$('signin').hidden=false;say('Could not start sign-in. Check the handle and provider.')}
  }
  let session
  try{session=(await client.init())?.session}
  catch{
    $('signin').hidden=false
    say(denied?'Sign-in cancelled. Nothing was published.':'Session unavailable. Start a fresh sign-in.')
    return
  }finally{clear()}
  if(!session){
    $('signin').hidden=false
    say(denied?'Sign-in cancelled. Nothing was published.':'Signed out.')
    return
  }
  $('logout').hidden=false
  $('logout').onclick=async()=>{
    try{
      await session.signOut()
      sessionStorage.removeItem(key)
      location.reload()
    }catch{say('Sign-out could not be confirmed. Try again.')}
  }
  const info=await session.getTokenInfo()
  if(info.sub!==session.did||httpsHost(info.iss)!=='eurosky.social'||httpsHost(info.aud)!=='eurosky.social'||info.scope.split(' ').sort().join(' ')!==metadata.scope)
    return say('Account, provider or permission mismatch. Sign out.')
  const handle=sessionStorage.getItem(key)
  if(!validHandle(handle)||!/^did:plc:[a-z2-7]{24}$/.test(session.did))return say('Cannot confirm the original handle in this tab. Sign out.')
  const doc=await get('https://plc.directory/'+session.did)
  const resolved=await get(pds+'/xrpc/com.atproto.identity.resolveHandle?'+new URLSearchParams({handle}))
  if(resolved.did!==session.did||alias(doc)!==handle||repository(doc,session.did)!=='eurosky.social')
    return say('Identity mismatch. Sign out.')
  say((callback?'HTTPS sign-in succeeded.':'Session restored.')+' Verified @'+handle+' and the exact create-only grant. Nothing was published.')
  $('restore').hidden=!callback
  $('restore').onclick=()=>location.reload()
}
start().catch(()=>{
  if(callback)history.replaceState(null,'',location.pathname)
  say('Could not verify the session. Sign out if available.')
})
