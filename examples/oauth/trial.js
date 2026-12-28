// Loopback only. Keep the receipt in this tab across sign-out.
const pds='https://eurosky.social'
const index='https://constellation.microcosm.blue'
const panel=document.createElement('article')
function log(line){
  if (!panel.isConnected) document.body.append(panel)
  panel.textContent+=line+'\n'
}
async function read(host,method,params){
  const response=await fetch(host+'/xrpc/'+method+'?'+new URLSearchParams(params),{
    credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)
  })
  if(!response.ok)throw Error('HTTP '+response.status)
  return response.json()
}
export async function ready(session,scope,collection){
  const handle=sessionStorage.getItem('trialHandle')
  if(!handle||!/^did:plc:[a-z2-7]{24}$/.test(session.did))throw Error('Sign in with a test handle.')
  const {did}=await read(pds,'com.atproto.identity.resolveHandle',{handle})
  if(did!==session.did)throw Error('Handle mismatch.')
  const doc=await (await fetch('https://plc.directory/'+did,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)})).json()
  if(doc.id!==did||!doc.alsoKnownAs.includes('at://'+handle)||!doc.service.some(s=>s.id==='#atproto_pds'&&s.serviceEndpoint===pds))throw Error('Identity or PDS mismatch.')
  log('Verified '+handle+' ↔ '+did)
  const result=await read(pds,'com.atproto.repo.listRecords',{repo:did,collection,limit:1})
  if(!Array.isArray(result.records)||result.records.length||result.cursor){
    log('Collection not confirmed empty. Publishing blocked.')
    return false
  }
  log('Trial collection empty.')
  if(performance.getEntriesByType('navigation')[0]?.type!=='reload'){
    log('Reload once to test session restoration and refresh before publishing.')
    return false
  }
  log('Session restored.')
  const info=await session.getTokenInfo(true)
  if(info.sub!==did||info.scope.split(' ').sort().join(' ')!==scope)throw Error('Refresh identity or permission mismatch.')
  log('Forced refresh succeeded with the same DID and permissions.')
  return true
}
export function created(uri,cid,did,record){
  const receipt={uri,cid,did,record,start:Date.now()}
  sessionStorage.setItem('trialReceipt',JSON.stringify(receipt))
  monitor(receipt,false)
}
export function resume(signedOut){
  const saved=sessionStorage.getItem('trialReceipt')
  if(saved)monitor(JSON.parse(saved),signedOut)
}
function monitor(receipt,signedOut){
  const {uri,cid,did,record,start}=receipt
  const {subject,$type:collection,text}=record
  const rkey=uri.split('/').pop()
  if(uri!=='at://'+did+'/'+collection+'/'+rkey||!cid)return log('Invalid receipt.')
  async function check(backlinks){
    const elapsed=((Date.now()-start)/1000).toFixed(1)
    const label=(signedOut?'Signed out · ':'')+elapsed+'s · '+(backlinks?'Backlinks':'Anonymous getRecord')
    try{
      if(backlinks){
        const page=await read(index,'blue.microcosm.links.getBacklinks',{subject,source:collection+':subject',limit:100})
        const hit=page.records.some(x=>x.did===did&&x.collection===collection&&x.rkey===rkey)
        log(label+(hit?' matched URI':page.cursor?' incomplete':' no match'))
      }else{
        const r=await read(pds,'com.atproto.repo.getRecord',{repo:did,collection,rkey})
        log(label+(r.uri===uri&&r.cid===cid&&r.value.$type===collection&&r.value.subject===subject&&r.value.text===text?' matched URI, CID, type, subject and text':' mismatch'))
      }
    }catch{log(label+' unavailable')}
  }
  check(false)
  if(signedOut)check(true)
  else for(const seconds of [10,60,300]){
    const delay=start+seconds*1000-Date.now()
    if(delay>=0)setTimeout(()=>check(true),delay)
  }
}
