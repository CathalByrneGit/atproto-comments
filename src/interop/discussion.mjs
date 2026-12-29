import {version} from '../moderation.mjs'
import {collection,makeRenderer,validCid} from '../render.mjs'
import {canonicalSubject} from '../subject.mjs'
import {validHandle} from '../handle.mjs'

const leaflet='pub.leaflet.comment',pckt='blog.pckt.mini.post',sky='app.bsky.feed.post'
const sources=new Map([[collection,'Native'],[leaflet,'Leaflet'],[pckt,'Pckt'],[sky,'Bluesky']])
const same=(ref,row)=>!!row&&ref?.uri===row.uri&&ref.cid===row.cid
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

// Inputs are current repository records plus a public AppView thread.
// Article bindings, verified handles and visibility decisions belong to the caller.
export function normalizeDiscussion({subject,document,records,thread,post,rules,handles=new Map(),visible=new Set()}){
  if(canonicalSubject(subject)!==subject)throw Error('Use the canonical URL')
  if(document&&!makeRenderer('site.standard.document').identity(document))throw Error('Invalid document')
  const rows=new Map(),conflicts=new Set()
  function add(row){
    if(!row||typeof row.uri!=='string'||!validCid(row.cid))return
    const old=rows.get(row.uri)
    if(old&&JSON.stringify(old)!==JSON.stringify(row))conflicts.add(row.uri)
    else rows.set(row.uri,row)
  }
  for(const row of records.slice(0,600)){
    if(row?.value?.$type!==sky)add(row)
  }
  function publicPost(node){
    const p=node?.post
    return node?.$type==='app.bsky.feed.defs#threadViewPost'&&p?.record?.$type===sky&&
      p.author?.did===p.uri?.split?.('/')[2]&&visible.has(version(p))&&!thread.post.threadgate?.record?.hiddenReplies?.includes?.(p.uri)&&
      !rules.hidden.has(p.uri)&&!rules.blocked.has(p.author?.did)&&
      !(p.labels?.length||p.author?.labels?.length||p.record.labels||p.viewer?.hiddenReply||
        p.author?.viewer?.blockedBy||p.author?.viewer?.blocking)
  }
  if(post&&validCid(post.cid)&&makeRenderer(sky).identity(post.uri)&&same(post,thread?.post)&&publicPost(thread)){
    let budget=200
    function walk(node,depth){
      if(depth>8||!Array.isArray(node.replies))return
      for(const child of node.replies){
        if(--budget<0)break
        if(!publicPost(child))continue
        const {uri,cid,record:value}=child.post
        if(uri===post.uri||!same(value.reply?.root,post)||!same(value.reply?.parent,node.post))continue
        add({uri,cid,value})
        walk(child,depth+1)
      }
    }
    walk(thread,1)
  }

  const threads=[]
  for(const [type,name] of sources){
    const renderer=makeRenderer(type),accepted=new Map()
    for(const row of rows.values()){
      const {uri,value:v}=row
      if(v?.$type!==type||conflicts.has(uri))continue
      const author=renderer.identity(uri)
      if(!author||typeof v.createdAt!=='string'||!Number.isFinite(Date.parse(v.createdAt))||rules.blocked.has(author.did)||rules.hidden.has(uri)||!rules.accepts(row))continue
      let parent
      if(type===collection){
        if(v.subject!==subject)continue
        parent=v.parent
      }else if(type===sky){
        if(!same(v.reply.parent,post))parent=v.reply.parent
      }else{
        if(!document||!visible.has(version(row)))continue
        if(type===leaflet){
          if(v.subject!==document||v.onPage!==undefined)continue
          if(v.reply!==undefined){
            const target=rows.get(v.reply?.parent)
            if(!target)continue
            parent={uri:target.uri,cid:target.cid}
          }
        }else{
          if(v.subject!==document&&!(v.subject===undefined&&v.reply))continue
          if(v.reply!==undefined){
            parent=v.reply?.parent
            if(!parent||!v.reply.root)continue
          }
        }
      }
      const value=renderer.clean({$type:type,subject,text:type===leaflet?v.plaintext:v.text,createdAt:v.createdAt,parent},subject)
      if(value)accepted.set(uri,{uri,cid:row.cid,value,handle:handles.get(author.did)})
    }
    let current,skip=Infinity
    for(const {row,depth} of renderer.threads([...accepted.values()],subject,rules.blocked,rules.hidden)){
      if(depth>skip)continue
      skip=Infinity
      if(!depth){
        current={root:row,items:[]}
        threads.push(current)
      }else if(type===pckt&&!same(rows.get(row.uri).value.reply.root,current.root)){
        skip=depth
        continue
      }
      current.items.push({
        source:name,uri:row.uri,cid:row.cid,depth,
        parent:row.value.parent?.uri??null,
        handle:validHandle(row.handle)?row.handle:null,
        createdAt:new Date(row.value.createdAt).toISOString(),
        text:row.value.text
      })
    }
  }
  return threads.flatMap(t=>t.items)
}

export function orderThreads(items){
  const groups=[]
  for(const item of items){
    if(item.depth===0)groups.push([])
    groups.at(-1).push(item)
  }
  return groups.sort(([a],[b])=>a.createdAt.localeCompare(b.createdAt)||a.uri.localeCompare(b.uri)).flat()
}

export function renderDiscussion(items){
  return items.map(({source,depth,handle,createdAt,text})=>{
    const author=validHandle(handle)?'@'+handle:'Unverified account'
    const date=new Date(createdAt).toISOString()
    return `<article style="margin-inline-start:${Math.max(0,Math.min(depth,3))}rem"><header>${escape(source)} · <bdi>${author}</bdi> · <time datetime="${date}">${date.slice(0,16).replace('T',' ')} UTC</time></header><p dir="auto">${escape(text)}</p></article>`
  }).join('\n')
}

export function discussion(input){
  return renderDiscussion(orderThreads(normalizeDiscussion(input)))
}
