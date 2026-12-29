// Look for a publisher-linked announcement. Never print identities or content.
import {read,pds} from '../../src/interop/read.mjs'
import {fetchRecord} from '../../src/interop/records.mjs'
import {readDiscussion} from '../../src/interop/index.mjs'

const rules={blocked:new Set(),hidden:new Set(),accepts:()=>true}
const collection='site.standard.document'
const {repos}=read('bsky.network','/xrpc/com.atproto.sync.listReposByCollection',{collection,limit:10})
const failures={anchor:0,link:0,lookup:0}
let references=0,matched=0,replies=0,errors=0
for(const {did:repo} of repos.slice(0,10)){
  if(replies||references>=6)break
  try{
    const {records}=read(pds(repo),'/xrpc/com.atproto.repo.listRecords',{repo,collection,limit:5})
    for(const {uri,value} of records.slice(0,5)){
      if(!value.bskyPostRef||!uri.startsWith('at://'+repo+'/'+collection+'/'))continue
      references++
      const base=value.site.startsWith('at://')?fetchRecord(value.site,'site.standard.publication').value.url:value.site
      let subject=base.replace(/\/$/,'')+(value.path||'')
      // Isolate announcement reading from Standard.site URL resolution.
      if(process.argv.includes('--direct')){
        const record=fetchRecord(value.bskyPostRef.uri,'app.bsky.feed.post')
        if(record.cid!==value.bskyPostRef.cid)break
        subject=record.value.embed?.external?.uri??record.value.facets?.flatMap(f=>f.features)
          .find(x=>x.$type==='app.bsky.richtext.facet#link')?.uri
        if(!subject)break
      }
      const result=readDiscussion({subject,post:value.bskyPostRef,rules})
      if(result.status['app.bsky.feed.post']!=='unavailable')matched++
      else failures[result.failures['app.bsky.feed.post']]++
      replies+=result.items.length
      break
    }
  }catch{errors++}
}
console.log({references,matched,replies,errors,failures})
if(!matched)process.exitCode=1
