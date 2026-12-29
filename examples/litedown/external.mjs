import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {read,pds} from '../../research/interop/read.mjs'
import {fetchRecord} from '../../research/interop/records.mjs'
import {discussion} from '../../research/interop/discussion.mjs'
import {moderation,version} from '../../src/moderation.mjs'
import {alias,didSource,repository} from '../../src/handle.mjs'
import {makeRenderer,validCid} from '../../src/render.mjs'
import {publicRead} from '../../src/reader.mjs'

const leaf='pub.leaflet.comment',note='blog.pckt.mini.post',sky='app.bsky.feed.post'
const doc='site.standard.document',hide='pub.leaflet.interactions.commentAuthorModeration'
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
const live={fetchRecord,hiddenFor,backlinks,verify,
  thread:uri=>read('public.api.bsky.app','/xrpc/app.bsky.feed.getPostThread',{uri,depth:8,parentHeight:0})}

export function external(subject,{document,post},rules,api=live){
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
    for(const type of [leaf,note]){
      try{
        if(type===leaf)for(const uri of api.hiddenFor(document))hidden.add(uri)
        const renderer=makeRenderer(type)
        const queue=api.backlinks(document,type+':subject')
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
            if(type===note&&queue.length<50)queue.push(...api.backlinks(uri,type+':reply.parent.uri'))
          }catch{console.warn('External record or replies unavailable')}
        }
      }catch{console.warn('External discussion source unavailable')}
    }
  }
  if(post){
    if(!makeRenderer(sky).identity(post.uri)||!validCid(post.cid))throw Error('Invalid announcement')
    thread=api.thread(post.uri)
    const root=thread.post?.record
    if(root?.reply||!(root?.embed?.external?.uri===subject||
      root?.facets?.some(f=>f.features?.some(x=>x.$type==='app.bsky.richtext.facet#link'&&x.uri===subject))))
      throw Error('Announcement URL mismatch')
    let remaining=200
    function visit(node,depth){
      if(!node.post||depth>8||--remaining<0)return
      const author=makeRenderer(sky).identity(node.post.uri)
      if(!author||author.did!==node.post.author?.did||rules.blocked.has(author.did)||hidden.has(node.post.uri))return
      visible.add(version(node.post))
      identify(author.did)
      for(const child of node.replies??[])visit(child,depth+1)
    }
    visit(thread,0)
  }
  return discussion({subject,document,post,thread,records,visible,handles:names,rules:{...rules,hidden}})
}

export function install(root,state,origin,bindings,api=live){
  const rules=moderation(state)
  for(const [path,binding] of Object.entries(bindings)){
    if(!/^\/posts\/[\w-]+\/$/.test(path))throw Error('Invalid article path')
    const file=join(root,path,'index.html'),subject=origin+path
    const html=readFileSync(file,'utf8').replace(/<!-- external:start -->[\s\S]*?<!-- external:end -->/g,'')
    if(!html.includes('data-subject="'+subject+'"')||!html.includes('<!-- discussion:end -->'))throw Error('Missing released discussion')
    let content=''
    try{content=external(subject,binding,rules,api)}catch{console.warn('External discussion unavailable for',path)}
    const section=content?'<!-- external:start --><section class="external-discussion"><h2>Discussion elsewhere</h2><p>Read-only replies from the last site build.</p>'+content+'</section><!-- external:end -->':''
    writeFileSync(file,html.replace('<!-- discussion:end -->',marker=>marker+section))
  }
}
if(import.meta.main){
  const [root,state,origin,file]=process.argv.slice(2)
  install(root,state,origin,JSON.parse(readFileSync(file,'utf8')))
}
