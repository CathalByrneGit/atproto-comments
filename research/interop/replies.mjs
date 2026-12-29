import {read,pds} from '../../src/interop/read.mjs'
import {fetchRecord} from '../../src/interop/records.mjs'

function isArticle(record){
  return typeof record.value.subject==='string'&&record.value.subject.split('/')[3]==='site.standard.document'
}

for(const collection of ['blog.pckt.mini.post','pub.leaflet.comment']){
  const stats={checked:0,matched:0,withoutSubject:0,documentAnchors:0,listingErrors:0,referenceErrors:0,indexErrors:0,anchorErrors:0}
  const {repos}=read('bsky.network','/xrpc/com.atproto.sync.listReposByCollection',{collection,limit:10})
  const strong=collection==='blog.pckt.mini.post'
  const source=collection+(strong?':reply.parent.uri':':reply.parent')
  for(const {did:repo} of repos.slice(0,3)){
    try{
      const {records}=read(pds(repo),'/xrpc/com.atproto.repo.listRecords',{repo,collection,limit:10})
      const replies=records.filter(r=>r.value?.reply&&r.uri.startsWith('at://'+repo+'/'+collection+'/'))
      if(process.argv.includes('--articles')){
        replies.sort((a,b)=>Number(isArticle(b))-Number(isArticle(a)))
      }
      for(const item of replies.slice(0,2)){
        let stage='referenceErrors'
        try{
          const {value,cid}=fetchRecord(item.uri,collection)
          if(cid!==item.cid)throw Error('Changed reply')
          const ref=value.reply.parent
          const subject=strong?ref.uri:ref
          const parent=fetchRecord(subject,collection)
          if(strong&&parent.cid!==ref.cid)throw Error('Changed parent')
          stage='indexErrors'
          const result=read('constellation.microcosm.blue','/xrpc/blue.microcosm.links.getBacklinks',{subject,source,limit:100})
          const found=result.records.some(r=>'at://'+r.did+'/'+r.collection+'/'+r.rkey===item.uri)
          stats.checked++
          if(!found)continue
          stats.matched++
          if(!value.subject)stats.withoutSubject++
          stage='anchorErrors'
          const root=strong?value.reply.root:null
          const anchor=strong&&root.uri!==subject?fetchRecord(root.uri,collection):parent
          if(strong&&root.cid!==anchor.cid)throw Error('Changed root')
          if(anchor.value.subject?.split('/')[3]==='site.standard.document'){
            fetchRecord(anchor.value.subject,'site.standard.document')
            stats.documentAnchors++
          }
        }catch{stats[stage]++}
      }
    }catch{stats.listingErrors++}
  }
  console.log(source,stats)
  if(!stats.matched)process.exitCode=1
}
