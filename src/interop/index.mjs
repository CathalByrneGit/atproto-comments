import {createClient} from './read.mjs'
import {fetchRecord as lookupRecord} from './records.mjs'
import {normalizeDiscussion,orderThreads} from './discussion.mjs'
import {version} from '../moderation.mjs'
import {alias,didSource,repository} from '../handle.mjs'
import {makeRenderer,validCid} from '../render.mjs'
import {publicRead} from '../reader.mjs'

const leaf='pub.leaflet.comment',note='blog.pckt.mini.post',sky='app.bsky.feed.post'
const doc='site.standard.document',hide='pub.leaflet.interactions.commentAuthorModeration'
function liveClient(limit){
  const {read,pds}=createClient(limit,Date.now()+30000)
  const handles=new Map()
  function verify(did){
    if(handles.has(did))return handles.get(did)
    const data=read(...didSource(did))
    if(repository(data,did)!==pds(did))return
    const name=alias(data)
    if(name&&publicRead(name,'/resolve-handle',{},3500)[1]?.did===did)handles.set(did,name)
    return handles.get(did)
  }
  function hiddenFor(document){
    const [, ,repo,,rkey]=document.split('/')
    const record=read(pds(repo),'/xrpc/com.atproto.repo.getRecord',{repo,collection:hide,rkey},true)
    if(record===null)return []
    if(record.uri!=='at://'+repo+'/'+hide+'/'+rkey||record.value?.$type!==hide||
      record.value.subject!==document||!Array.isArray(record.value.hidden))throw Error('Invalid moderation')
    return record.value.hidden
  }
  function backlinks(subject,source){
    const page=read('constellation.microcosm.blue','/xrpc/blue.microcosm.links.getBacklinks',{subject,source,limit:50})
    return page.records.slice(0,50).map(r=>'at://'+r.did+'/'+r.collection+'/'+r.rkey)
  }
  return {hiddenFor,backlinks,verify,
    fetchRecord:(uri,type)=>lookupRecord(uri,type,params=>read(pds(params.repo),'/xrpc/com.atproto.repo.getRecord',params)),
    thread:uri=>read('public.api.bsky.app','/xrpc/app.bsky.feed.getPostThread',{uri,depth:8,parentHeight:0})}
}

function readSource(subject,{document,post},rules,api,source,status){
  const partial=()=>{status[source]='partial'}
  const records=[],visible=new Set(),names=new Map(),seen=new Set()
  const hidden=new Set(rules.hidden)
  let thread
  const identify=did=>{
    if(names.size>=25)return
    if(!names.has(did))try{names.set(did,api.verify(did))}catch{names.set(did,undefined)}
  }
  if(document){
    if(!makeRenderer(doc).identity(document))throw Error('Invalid document')
    const {value}=api.fetchRecord(document,doc)
    const site=value.site.startsWith('at://')?api.fetchRecord(value.site,'site.standard.publication').value.url:value.site
    if(site.replace(/\/$/,'')+(value.path||'')!==subject)throw Error('Document URL mismatch')
    const type=source
    if(type===leaf)for(const uri of api.hiddenFor(document))hidden.add(uri)
    const renderer=makeRenderer(type)
    const queue=api.backlinks(document,type+':subject')
    if(queue.length>=50)partial()
    for(let i=0;i<queue.length&&i<50;i++){
      const uri=queue[i],author=renderer.identity(uri)
      if(!author||seen.has(uri)||hidden.has(uri)||rules.blocked.has(author.did))continue
      seen.add(uri)
      try{
        const row=api.fetchRecord(uri,type)
        if(!rules.accepts(row)||row.value.labels||row.value.subject!==document&&
          !(type===note&&row.value.subject===undefined&&row.value.reply))continue
        records.push(row)
        visible.add(version(row))
        identify(author.did)
        if(type===note&&queue.length<50){
          queue.push(...api.backlinks(uri,type+':reply.parent.uri'))
          if(queue.length>=50)partial()
        }
      }catch{partial()}
    }
  }
  if(post){
    if(!makeRenderer(sky).identity(post.uri)||!validCid(post.cid))throw Error('Invalid announcement')
    thread=api.thread(post.uri).thread
    if(thread.post?.uri!==post.uri||thread.post?.cid!==post.cid)throw new Error('Changed announcement',{cause:'anchor'})
    const root=thread.post?.record
    if(root?.reply||!(root?.embed?.external?.uri===subject||
      root?.facets?.some(f=>f.features?.some(x=>x.$type==='app.bsky.richtext.facet#link'&&x.uri===subject))))
      throw new Error('Announcement URL mismatch',{cause:'link'})
    let remaining=200
    function visit(node,depth){
      if(depth>8||--remaining<0)return partial()
      if(!node.post)return
      const author=makeRenderer(sky).identity(node.post.uri)
      if(!author||author.did!==node.post.author?.did||rules.blocked.has(author.did)||hidden.has(node.post.uri))return
      visible.add(version(node.post))
      identify(author.did)
      for(const child of node.replies??[])visit(child,depth+1)
    }
    visit(thread,0)
  }
  return normalizeDiscussion({subject,document,post,thread,records,visible,handles:names,rules:{...rules,hidden}})
}


// A failed or invalid remote source must never remove another source's rows.
export function readDiscussion({subject,document,post,rules,native=[],handles=new Map()},api){
  const items=normalizeDiscussion({subject,rules,records:native,handles})
  const status={},failures={}
  for(const source of [leaf,note,sky]){
    const binding=source===sky?{post}:{document}
    if(!(source===sky?post:document))continue
    status[source]='ok'
    try{items.push(...readSource(subject,binding,rules,api??liveClient(source===sky?20:40),source,status))}
    catch(error){
      status[source]='unavailable'
      failures[source]=['anchor','link'].includes(error?.cause)?error.cause:'lookup'
    }
  }
  return {items:orderThreads(items),status,failures}
}
