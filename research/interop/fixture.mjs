import {collection} from '../../src/render.mjs'
import {version} from '../../src/moderation.mjs'

export function fixture(rules){
  const did='did:plc:abcdefghijklmnopqrstuvwx'
  const other='did:plc:bcdefghijklmnopqrstuvwxy'
  const subject='https://example.org/article/'
  const document='at://'+did+'/site.standard.document/3mukckkmwhu2u'
  const cid='bafyreia'+'a'.repeat(51)
  let index=0
  function row(type,text,extra={},author=did){
    const uri='at://'+author+'/'+type+'/3mukckkmwhu2'+('234567abcdefghijk'[index++])
    return {uri,cid,value:{$type:type,...(type==='pub.leaflet.comment'?{plaintext:text}:{text}),createdAt:'2026-01-01T10:00:00Z',...extra}}
  }
  const ref=({uri,cid})=>({uri,cid})
  const native=row(collection,'Can we compare the figures?',{subject})
  const leaf=row('pub.leaflet.comment','Is the data public?',{subject:document})
  const answer=row(leaf.value.$type,'Yes, see the appendix.',{subject:document,reply:{parent:leaf.uri}},other)
  const note=row('blog.pckt.mini.post','What about earlier years?',{subject:document})
  const reply=row(note.value.$type,'The series starts in 2010.',{reply:{root:ref(note),parent:ref(note)}},other)
  const root=row('app.bsky.feed.post','Article announcement')
  const sky=row(root.value.$type,'Thanks for sharing.',{reply:{parent:ref(root),root:ref(root)}},other)
  const view=(item,author)=>({$type:'app.bsky.feed.defs#threadViewPost',post:{...ref(item),author:{did:author},record:item.value},replies:[]})
  const thread=view(root,did)
  thread.replies.push(view(sky,other))
  const records=[native,leaf,answer,note,reply]
  return {subject,document,records,post:ref(root),thread,rules,
    handles:new Map([[did,'reader.example.org'],[other,'author.example.org']]),
    visible:new Set([...records,root,sky].map(version))}
}
