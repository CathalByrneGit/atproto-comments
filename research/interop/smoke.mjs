// Aggregate counts only. No account data, URLs or content leave the process as output.
import {read,pds} from '../../src/interop/read.mjs'
import {fetchRecord} from '../../src/interop/records.mjs'
import {readDiscussion} from '../../src/interop/index.mjs'

const rules={blocked:new Set(),hidden:new Set(),accepts:()=>true}
const collection=process.argv.includes('--pckt')?'blog.pckt.mini.post':'pub.leaflet.comment'
const {repos}=read('bsky.network','/xrpc/com.atproto.sync.listReposByCollection',{collection,limit:10})
let tested=false
for(const {did:repo} of repos.slice(0,3)){
  if(tested)break
  try{
    const {records}=read(pds(repo),'/xrpc/com.atproto.repo.listRecords',{repo,collection,limit:10})
    for(const row of records.slice(0,10)){
      const document=row.value.subject
      if(document?.split('/')[3]!=='site.standard.document')continue
      const {value}=fetchRecord(document,'site.standard.document')
      const base=value.site.startsWith('at://')?fetchRecord(value.site,'site.standard.publication').value.url:value.site
      const subject=base.replace(/\/$/,'')+(value.path||'')
      const {items,status}=readDiscussion({subject,document,post:value.bskyPostRef,rules})
      console.log(status,'sources',[...new Set(items.map(item=>item.source))],'eligible rows',items.length,'replies',items.filter(i=>i.depth).length)
      tested=items.some(item=>item.source===(collection==='pub.leaflet.comment'?'Leaflet':'Pckt'))
      break
    }
  }catch{console.warn('Sample unavailable')}
}
if(!tested)process.exitCode=1
