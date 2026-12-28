import {createHash,randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {canonicalSubject} from './subject.mjs'
import {build} from './reader.mjs'
import {collection as trialCollection} from './render.mjs'

export {canonicalSubject,trialCollection}

function read(path,fallback){
  try{return readFileSync(path,'utf8')}
  catch(error){if(error.code==='ENOENT')return fallback;throw error}
}

// State stays outside the publishing directory. Keep one ledger per URL and NSID.
export function buildComments({subject,collection=trialCollection,stateDir='.reader/cache',blocked=[],hidden=[],read:transport,now}){
  subject=canonicalSubject(subject)
  const key=createHash('sha256').update(JSON.stringify([collection,subject])).digest('hex')
  const state=join(stateDir,key+'.json')
  const list=(name,also)=>new Set([...also,...read(join(stateDir,name),'').split('\n').map(s=>s.trim()).filter(Boolean)])
  const result=build({subject,collection,read:transport,now,previous:JSON.parse(read(state,'{}')),
    blocked:list('blocklist.txt',blocked),hidden:list('hidden.txt',hidden)})
  mkdirSync(stateDir,{recursive:true})
  const temp=state+'.'+randomUUID()+'.tmp'
  writeFileSync(temp,JSON.stringify({...result.snapshot,ledger:result.ledger}),{mode:0o600})
  renameSync(temp,state)
  return {html:result.fragment,snapshot:result.snapshot}
}

const start='<!-- atproto-comments -->',end='<!-- /atproto-comments -->'
export function insertComments(template,html){
  const pos=template.indexOf(start)
  const last=template.indexOf(end)
  if(pos<0||pos!==template.lastIndexOf(start)||last!==template.lastIndexOf(end)||(last>=0&&last<pos))
    throw Error('Expected one <!-- atproto-comments --> marker with an optional closing marker')
  const tail=last<0?pos+start.length:last+end.length
  return template.slice(0,pos)+start+'\n'+html+'\n'+end+template.slice(tail)
}
