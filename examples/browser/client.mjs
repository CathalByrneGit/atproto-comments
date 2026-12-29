import {byAuthor,pageLimit} from '../../src/discovery.mjs'
import {identity,collection,clean,validCid,render,threads} from '../../src/render.mjs'
import {validHandle,didSource,alias,repository,httpsHost} from '../../src/handle.mjs'

const index='constellation.microcosm.blue'
const resolver='public.api.bsky.app'
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))

// No ambient credentials, redirects or unbounded response bodies on public reads.
export async function get(url,signal){
  const res=await fetch(url,{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])})
  const reader=res.body.getReader(),decoder=new TextDecoder()
  let text='',size=0
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    if((size+=value.length)>300000){await reader.cancel();throw Error('Oversized response')}
    text+=decoder.decode(value,{stream:true})
  }
  const data=JSON.parse(text+decoder.decode())
  if(!res.ok){
    if([400,404].includes(res.status)&&data?.error==='RecordNotFound')return null
    throw Error('Read failed')
  }
  if(!data||typeof data!=='object')throw Error('Invalid response')
  return data
}

export function browserClient({subject,hosts,clientId,loopback}){
  const allowed=new Set(hosts)
  function checked(host){
    const bluesky=allowed.has('bsky.social')&&validHandle(host)&&host.endsWith('.host.bsky.network')
    if(!allowed.has(host)&&!bluesky)throw Error('Unsupported host')
    return 'https://'+host
  }
  async function resolve(handle,signal){
    if(!validHandle(handle))throw Error('Invalid handle')
    const row=await get('https://'+resolver+'/xrpc/com.atproto.identity.resolveHandle?'+new URLSearchParams({handle}),signal)
    if(!didSource(row.did))throw Error('Unsupported identity')
    return row.did
  }
  async function account(did,signal){
    const [host,path]=didSource(did)
    const doc=await get(checked(host)+path,signal)
    const pds=repository(doc,did)
    checked(pds)
    return {pds,handle:alias(doc)}
  }
  async function discover(handle){
    const signal=AbortSignal.timeout(18000)
    const did=await resolve(handle,signal)
    const info=await account(did,signal)
    if(info.handle!==handle)throw Error('Unverified handle')
    const pds=checked(info.pds)
    const resource=await get(pds+'/.well-known/oauth-protected-resource',signal)
    if(httpsHost(resource.resource)!==info.pds||!Array.isArray(resource.authorization_servers))throw Error()
    const issuer=httpsHost(resource.authorization_servers[0])
    const auth=await get(checked(issuer)+'/.well-known/oauth-authorization-server',signal)
    if(httpsHost(auth.issuer)!==issuer)throw Error()
    for(const endpoint of [auth.authorization_endpoint,auth.token_endpoint,auth.pushed_authorization_request_endpoint]){
      if(new URL(endpoint).origin!==checked(issuer))throw Error('Unexpected login endpoint')
    }
    return {handle,did,pds:info.pds,issuer}
  }
  async function policy(){
    const data=await get(new URL('/comment-policy.json',location.origin),AbortSignal.timeout(6000))
    if(data.version!==1||!Array.isArray(data.excluded)||data.collection!==collection)throw Error('Unknown policy')
    return {policy:data.policy,excluded:new Set(data.excluded)}
  }
  // A transient failure must never blank the last successfully rendered discussion.
  // Never reuse a previous record on confirmed deletion, edit, or exclusion.
  const known=new Set(Array.from(document.querySelectorAll('#comment-list article[data-uri]'),el=>el.dataset.uri))
  const recentKey='recent:'+subject
  for(const uri of JSON.parse(sessionStorage.getItem(recentKey)||'[]'))if(identity(uri))known.add(uri)
  let previous=new Map()
  let initial=true
  async function refresh(receipt){
    const rules=await policy()
    if(rules.policy!=='open')return {policy:rules.policy,html:'',found:false}
    const signal=AbortSignal.timeout(20000)
    const candidates=new Set(),cursors=new Set()
    if(identity(receipt))candidates.add(receipt)
    for(const uri of known)if(identity(uri))candidates.add(uri)
    let incomplete=false,cursor
    try{
      for(let page=0;page<pageLimit;page++){
        const query=new URLSearchParams({subject,source:collection+':subject',limit:100})
        if(cursor)query.set('cursor',cursor)
        const data=await get('https://'+index+'/xrpc/blue.microcosm.links.getBacklinks?'+query,signal)
        if(!Array.isArray(data.records)||data.records.length>100)throw Error()
        for(const row of data.records){
          if(row?.collection!==collection||typeof row.did!=='string'||typeof row.rkey!=='string')continue
          const uri='at://'+row.did+'/'+collection+'/'+row.rkey
          if(identity(uri))candidates.add(uri)
        }
        cursor=data.cursor
        if(!cursor)break
        if(typeof cursor!=='string'||cursor.length>2048||cursors.has(cursor))throw Error()
        cursors.add(cursor)
      }
      if(cursor)incomplete=true
    }catch{incomplete=true}
    const profiles=new Map(),rows=new Map(),unavailable=new Set()
    // Exclusions consume no verification slots, including after a timeout.
    const eligible=[]
    for(const uri of candidates){
      if(rules.excluded.size&&(rules.excluded.has(await digest(identity(uri).did))||
        rules.excluded.has(await digest(uri))))continue
      eligible.push(uri)
    }
    const queue=byAuthor(eligible)
    if(queue.length<eligible.length)incomplete=true
    async function profile(did){
      const info=await account(did,signal)
      try{
        if(info.handle&&await resolve(info.handle,signal)===did)return info
      }catch{}
      return {pds:info.pds}
    }
    async function worker(){
      while(queue.length&&!signal.aborted){
        const uri=queue.shift(),{did,rkey}=identity(uri)
        try{
          if(!profiles.has(did))profiles.set(did,profile(did))
          const {pds,handle}=await profiles.get(did)
          const data=await get(checked(pds)+'/xrpc/com.atproto.repo.getRecord?'+new URLSearchParams({repo:did,collection,rkey}),signal)
          if(!data)continue
          const value=clean(data.value,subject)
          if(data.uri===uri&&validCid(data.cid)&&value)
            rows.set(uri,{uri,cid:data.cid,value,handle,verifiedAt:Date.now()})
        }catch{incomplete=true;unavailable.add(uri)}
      }
    }
    await Promise.all(Array.from({length:4},worker))
    if(signal.aborted)incomplete=true
    for(const uri of queue)unavailable.add(uri)
    for(const uri of unavailable){
      const old=previous.get(uri)
      if(old&&Date.now()-old.verifiedAt<7*86400000)rows.set(uri,{...old,stale:true})
    }
    // The static HTML has no trusted machine-readable copy of every parent.
    // Preserve it as a whole only when no existing record could be checked.
    const keep=initial&&rules.excluded.size===0&&known.size>0&&rows.size===0&&
      [...known].every(uri=>unavailable.has(uri))
    const ordered=Array.from(candidates,uri=>rows.get(uri)).filter(Boolean)
    const empty=new Set()
    const visible=threads(ordered,subject,empty,empty).map(item=>item.row)
    if(!keep){
      initial=false
      previous=new Map(visible.map(row=>[row.uri,row]))
      known.clear()
      for(const row of visible)known.add(row.uri)
    }
    if(receipt&&visible.some(row=>row.uri===receipt&&!row.stale)){
      const recent=JSON.parse(sessionStorage.getItem(recentKey)||'[]')
      sessionStorage.setItem(recentKey,JSON.stringify([...new Set([receipt,...recent])].slice(0,20)))
    }
    return {policy:'open',html:render(visible,subject,empty,empty),incomplete,visible,keep,
      found:visible.some(row=>row.uri===receipt&&!row.stale)}
  }
  return {discover,policy,refresh,clientId,loopback}
}
