import {byAuthor,pageLimit} from './discovery.mjs'
import {alias,validHandle,repository,didSource,httpsHost} from './handle.mjs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {clean,collection,identity,makeRenderer,validCid} from './render.mjs'
import {canonicalSubject} from './subject.mjs'
const lifetime=7*86400000
const txt=fileURLToPath(new URL('./resolve-txt.mjs',import.meta.url))
const helper=fileURLToPath(new URL('./public-read.mjs',import.meta.url))

export function publicRead(host,path,params,timeout){
  if(path==='/resolve-handle'){
    const start=Date.now()
    const did=execFileSync(process.execPath,[txt,host],{encoding:'utf8',timeout,maxBuffer:4096,stdio:['ignore','pipe','ignore']})
    if(did)return [200,{did}]
    const remaining=timeout-(Date.now()-start)
    if(remaining<=0)throw Error('Lookup timeout')
    return publicRead(host,'/.well-known/atproto-did',{},remaining)
  }
  const args=[helper,host,path,new URLSearchParams(params).toString()]
  return JSON.parse(execFileSync(process.execPath,args,{timeout,maxBuffer:300000,stdio:['ignore','pipe','ignore']}))
}

function requests(read,ms){
  const deadline=Date.now()+ms
  return function get(host,path,params={}){
    const remaining=deadline-Date.now()
    if(remaining<=0)throw Error('Budget exhausted')
    const [status,data]=read(host,path,params,Math.min(5000,remaining))
    if(path==='/xrpc/com.atproto.repo.getRecord' && [400,404].includes(status) && data?.error==='RecordNotFound')return null
    if(status!==200||!data||typeof data!=='object')throw Error('Read failed')
    return data
  }

}

export function discover(handle,read=publicRead){
  if(!validHandle(handle))throw Error('Invalid handle')
  const get=requests(read,22000)
  const {did}=get(handle,'/resolve-handle')
  const source=didSource(did)
  if(!source)throw Error('Unsupported identity')
  const doc=get(...source)
  const pds=repository(doc,did)
  if(!pds||alias(doc)!==handle)throw Error('Identity mismatch')
  const resource=get(pds,'/.well-known/oauth-protected-resource')
  const issuer=httpsHost(resource.authorization_servers?.[0])
  if(!issuer||httpsHost(resource.resource)!==pds)throw Error('Unexpected resource')
  const metadata=get(issuer,'/.well-known/oauth-authorization-server')
  if(httpsHost(metadata.issuer)!==issuer)throw Error('Unexpected issuer')
  return {handle,did,pds,issuer}
}

export function checkParent(uri,subject,blocked,hidden,read=publicRead){
  const author=identity(uri)
  if(!author||blocked.has(author.did)||hidden.has(uri))return null
  const {did,rkey}=author
  const get=requests(read,11000)
  const pds=repository(get(...didSource(did)),did)
  if(!pds)return null
  const row=get(pds,'/xrpc/com.atproto.repo.getRecord',{repo:did,collection,rkey})
  if(row?.uri===uri&&validCid(row.cid)&&clean(row.value,subject))return {uri,cid:row.cid}
  return null
}

export function build({subject,collection:nsid,read=publicRead,now=Date.now(),previous={},accepts=()=>true,blocked=new Set(),hidden=new Set()}={}){
  subject=canonicalSubject(subject)
  const {identity,clean,threads,render}=makeRenderer(nsid)
  const type=nsid??collection
  if(previous.subject && (previous.subject!==subject||previous.version!==1||(previous.collection??collection)!==type))
    throw Error('Reader state belongs to another discussion')
  const get=requests(read,60000)
  const ledger=new Set((previous.ledger??[]).filter(uri=>identity(uri)))
  const prior=new Map((previous.rows??[]).map(row=>[row.uri,row]))
  const rows=[]
  const discovered=new Set(),cursors=new Set()
  let incomplete=false
  try{
    let cursor
    for(let page=0;page<pageLimit;page++){
      const params={subject,source:type+':subject',limit:100}
      if(cursor)params.cursor=cursor
      const result=get('constellation.microcosm.blue','/xrpc/blue.microcosm.links.getBacklinks',params)
      if(!Array.isArray(result.records)||result.records.length>100)throw Error('Bad page')
      for(const item of result.records){
        if(!item||![item.did,item.collection,item.rkey].every(x=>typeof x==='string'))continue
        const uri='at://'+item.did+'/'+item.collection+'/'+item.rkey
        const author=identity(uri)
        if(author&&!blocked.has(author.did)&&!hidden.has(uri)&&!ledger.has(uri))discovered.add(uri)
      }
      cursor=result.cursor
      if(!cursor)break
      if(typeof cursor!=='string'||cursor.length>2048||cursors.has(cursor))throw Error('Bad cursor')
      cursors.add(cursor)
    }
    if(cursor)incomplete=true
  }catch{incomplete=true}

  const selected=new Set(byAuthor(discovered))
  if(selected.size<discovered.size)incomplete=true
  for(const uri of discovered)if(selected.has(uri))ledger.add(uri)
  const servers=new Map(), handles=new Map()
  for(const uri of byAuthor(ledger,Infinity)){
    const {did,rkey}=identity(uri)
    if(blocked.has(did)||hidden.has(uri))continue
    let row
    try{
      if(!servers.has(did)){
        servers.set(did,null)
        const doc=get(...didSource(did))
        const pds=repository(doc,did)
        servers.set(did,pds)
        const handle=alias(doc)
        if(handle&&pds){
          try{
            if(get(handle,'/resolve-handle').did===did)handles.set(did,handle)
          }catch{ /* Keep the comment without an unverified handle. */ }
        }
      }
      const server=servers.get(did)
      if(server===null)throw Error('Unresolved PDS')
      if(!server){incomplete=true;continue}
      const record=get(server,'/xrpc/com.atproto.repo.getRecord',{repo:did,collection:type,rkey})
      if(!record)continue
      if(record.uri!==uri){incomplete=true;continue}
      row={...record,verifiedAt:now,stale:false}
    }catch{
      incomplete=true
      const old=prior.get(uri)
      if(!old||!Number.isSafeInteger(old.verifiedAt)||old.verifiedAt>now||now-old.verifiedAt>=lifetime)continue
      row={...old,stale:true}
    }
    const value=clean(row.value,subject,now)
    if(value&&validCid(row.cid))
      rows.push({uri,handle:handles.get(did),cid:row.cid,value,verifiedAt:row.verifiedAt,stale:row.stale})
  }

  // Keep the original display order independent of the verification schedule.
  const verified=new Map(rows.map(row=>[row.uri,row]))
  const ordered=Array.from(ledger,uri=>verified.get(uri)).filter(Boolean)
  const review=threads(ordered,subject,blocked,hidden,now).map(({row})=>row)
  // Run threading again so no reply leaks through an unapproved parent.
  const visible=threads(review.filter(accepts),subject,blocked,hidden,now).map(({row})=>row)
  const body=render(visible,subject,blocked,hidden,now)
  const html=`<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>Comments</title>
<style>
body{margin:3rem auto;padding:0 1rem;max-width:38rem;font:1rem/1.6 system-ui;overflow-wrap:anywhere;color:#19232c;background:white}
.reply{margin-left:1rem;padding-left:.6rem;border-left:2px solid #aac6bf}article{border-top:1px solid #aac6bf;padding:1.2rem 0}bdi{color:#22584e;font-weight:600}
p{white-space:pre-wrap}small{color:#545e62}
</style>
<main><h1>Comments</h1><p>${subject}</p>
<small>Snapshot · ${new Date(now).toISOString()}</small>
${incomplete?'<p>Some sources were unavailable or unsupported. Results may be incomplete.</p>':''}
${body||(incomplete?'<p>No verified comments available.</p>':'<p>No comments yet.</p>')}
</main></html>\n`
  const fragment='<section class="atproto-comments" aria-label="Comments">'+
    (incomplete?'<p>Some comments may be missing.</p>':'')+
    (body||(incomplete?'<p>No verified comments available.</p>':'<p>No comments yet.</p>'))+'</section>'
  return {html,fragment,review,ledger:[...ledger],snapshot:{version:1,subject,collection:type,generatedAt:now,incomplete,rows:visible}}
}
