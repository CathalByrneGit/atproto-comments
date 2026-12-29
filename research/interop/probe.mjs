import {CID} from 'multiformats/cid'
import {read,pds,schemas} from './read.mjs'

const documentType='site.standard.document'
function fetchRecord(uri,type){
  const [scheme,empty,repo,collection,rkey,...rest]=uri.split('/')
  if(scheme!=='at:'||empty||collection!==type||rest.length||!rkey||!/^[-a-zA-Z0-9._~:]{1,512}$/.test(rkey))throw Error('Invalid reference')
  const record=read(pds(repo),'/xrpc/com.atproto.repo.getRecord',{repo,collection,rkey})
  if(record.uri!==uri||record.value.$type!==type||!CID.parse(record.cid))throw Error('Unexpected record')
  return record
}

function sample(collection){
  const stats={listed:0,linked:0,rediscovered:0,documents:0,publications:0,threads:0,parents:0,errors:0}
  const {repos}=read('bsky.network','/xrpc/com.atproto.sync.listReposByCollection',{collection,limit:10})
  for(const {did:repo} of repos.slice(0,3)){
    try{
      const {records}=read(pds(repo),'/xrpc/com.atproto.repo.listRecords',{repo,collection,limit:10})
      const candidates=records.slice(0,10).filter(r=>r.uri.startsWith('at://'+repo+'/'+collection+'/')&&r.value.$type===collection)
      stats.listed+=candidates.length
      const linked=candidates.filter(r=>r.value.subject?.split('/')[3]===documentType)
      stats.linked+=linked.length
      const item=linked.find(r=>r.value.reply)??linked[0]
      if(!item)continue
      const {cid,value}=fetchRecord(item.uri,collection)
      if(cid!==item.cid)throw Error('Record changed')
      const {subject,reply}=value
      const {value:doc}=fetchRecord(subject,documentType)
      stats.documents++
      const result=read('constellation.microcosm.blue','/xrpc/blue.microcosm.links.getBacklinks',
        {subject,source:collection+':subject',limit:100})
      if(result.records.some(r=>'at://'+r.did+'/'+r.collection+'/'+r.rkey===item.uri))stats.rediscovered++
      if(reply){
        const ref=reply.parent
        const parent=fetchRecord(typeof ref==='string'?ref:ref.uri,collection)
        if(parent.value.subject===subject&&(typeof ref==='string'||parent.cid===ref.cid))stats.parents++
      }
      if(doc.site?.startsWith('at://')){
        fetchRecord(doc.site,'site.standard.publication')
        stats.publications++
      }
      if(doc.bskyPostRef){
        const {uri,cid}=doc.bskyPostRef
        const {thread}=read('public.api.bsky.app','/xrpc/app.bsky.feed.getPostThread',{uri,depth:1,parentHeight:0})
        if(thread.post?.uri===uri&&thread.post.cid===cid)stats.threads++
      }
    }catch{stats.errors++}
  }
  console.log(collection,stats)
  if(!stats.rediscovered)process.exitCode=1
}

for(const collection of ['pub.leaflet.comment','blog.pckt.mini.post'])sample(collection)
for(const domain of ['standard.site','pckt.blog']){
  const types=schemas(domain)
  console.log(domain,types.length,'schemas',types.filter(t=>/comment/i.test(t.id)).length,'comment names')
}
