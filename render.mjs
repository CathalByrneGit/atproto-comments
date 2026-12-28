// Inputs are already resolved PDS records. No network access or handle display.
import {Lexicons} from '@atproto/lexicon'
import schema from './comment.json' with {type:'json'}
const lex=new Lexicons([schema])
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export function render(rows,subject,blocked,hidden){
 if(!subject.startsWith('https://'))throw Error('Expect HTTPS subject')
 const byUri=new Map()
 for(const {uri,value} of rows){
  const [,did,collection,key,extra]=typeof uri==='string'?uri.replace(/^at:\/\//,'/').split('/'):[]
  if(uri!=='at://'+did+'/'+schema.id+'/'+key||extra!==undefined||collection!==schema.id||
     !/^did:plc:[a-z2-7]{24}$/.test(did)||! /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/.test(key)||
     blocked.has(did)||hidden.has(uri)||value?.$type!==schema.id||value.subject!==subject||
     !lex.validate(schema.id,value).success||!value.text.trim())continue
  byUri.set(uri,'<article><bdi>'+escape(did)+'</bdi><p dir="auto">'+escape(value.text)+'</p></article>')
 }
 return [...byUri.values()].join('\n')
}
