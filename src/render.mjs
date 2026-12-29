import {validHandle,didSource} from './handle.mjs'
import {isValidNsid,isDatetimeString,isAtUriString,isValidTid} from '@atproto/syntax'
import {CID} from 'multiformats/cid'
import schema from './comment.json' with {type:'json'}
export const collection=schema.id
const limits=schema.defs.main.record.properties.text
const segmenter=new Intl.Segmenter()
export function validCid(cid){
  if(typeof cid!=='string'||!/^b[a-z2-7]{20,128}$/.test(cid))return false
  try{return CID.parse(cid).toString()===cid}catch{return false}
}

export function makeRenderer(collection=schema.id){
  if(typeof collection!=='string'||!isValidNsid(collection))throw Error('Invalid collection NSID')
  const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

  function identity(uri){
    if(typeof uri!=='string'||!isAtUriString(uri))return
    const [did,type,rkey]=uri.slice(5).split('/')
    if(uri==='at://'+did+'/'+collection+'/'+rkey && type===collection &&
       didSource(did) && isValidTid(rkey))
      return {did,rkey}
  }

  function clean(value,subject,now=Date.now()){
    if(value?.$type!==collection || value.subject!==subject)return
    const {text,createdAt}=value
    if(typeof text!=='string'||!text.trim()||new TextEncoder().encode(text).length>limits.maxLength||
       [...segmenter.segment(text)].length>limits.maxGraphemes||
       typeof createdAt!=='string'||createdAt.length>64||!isDatetimeString(createdAt)||
       Date.parse(createdAt)>now+300000)return
    const record={$type:collection,subject,text,createdAt}
    if(value.parent!==undefined){
      if(!identity(value.parent?.uri)||!validCid(value.parent.cid))return
      record.parent={uri:value.parent.uri,cid:value.parent.cid}
    }
    return record
  }

  const label=iso=>iso.slice(0,16).replace('T',' ')+' UTC'

  // Only a root can start a thread. Orphans, cycles and obsolete parent versions
  // stay out of both the public snapshot and the rendered discussion.
  function threads(rows,subject,blocked,hidden,now=Date.now()){
    const byUri=new Map(),children=new Map(),result=[]
    for(const row of rows){
      const author=identity(row?.uri)
      if(!author||blocked.has(author.did)||hidden.has(row.uri)||!clean(row.value,subject,now))continue
      byUri.set(row.uri,row)
    }
    for(const row of byUri.values()){
      const parent=row.value.parent
      if(parent&&byUri.get(parent.uri)?.cid!==parent.cid)continue
      if(!children.has(parent?.uri))children.set(parent?.uri,[])
      children.get(parent?.uri).push(row)
    }
    function visit(parent,depth){
      if(depth>8)return
      for(const row of children.get(parent)??[]){
        result.push({row,depth,parentHandle:byUri.get(parent)?.handle})
        visit(row.uri,depth+1)
      }
    }
    visit(undefined,0)
    return result
  }

  function render(rows,subject,blocked,hidden,now=Date.now()){
    if(!subject.startsWith('https://'))throw Error('Expect HTTPS subject')
    return threads(rows,subject,blocked,hidden,now).map(({row,depth,parentHandle})=>{
      const {value,handle,verifiedAt,stale,uri,cid}=row
      const date=new Date(value.createdAt).toISOString()
      const name=validHandle(handle)?'@'+handle:'Unverified account'
      const verification=Number.isSafeInteger(verifiedAt)&&verifiedAt>=0&&verifiedAt<=now
        ? 'Last verified '+label(new Date(verifiedAt).toISOString()):''
      const ref=validCid(cid)&&!stale&&depth<8?` data-uri="${uri}" data-cid="${cid}"`:''
      const author=depth?'<small>↳ Reply to '+(validHandle(parentHandle)?'@'+parentHandle:'comment')+'</small>':''
      const indent=depth?` class="reply depth-${Math.min(depth,3)}"`:''
      return `<article${indent}${ref}>${author}<header><bdi>${name}</bdi> <time title="${verification}" datetime="${date}">${label(date)}</time></header><p dir="auto">${escape(value.text)}</p>${stale?'<small>Cached · '+verification+'</small>':''}</article>`
    }).join('\n')
  }
  return {identity,clean,threads,render}
}
export const {identity,clean,threads,render}=makeRenderer()
