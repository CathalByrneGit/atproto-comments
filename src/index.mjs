import {discussionState} from './state.mjs'
import {moderation,savePrivate} from './moderation.mjs'
import {canonicalSubject} from './subject.mjs'
import {build} from './reader.mjs'
import {makeRenderer,collection as trialCollection} from './render.mjs'

export {canonicalSubject,trialCollection}

// State stays outside the publishing directory. Keep one ledger per URL and NSID.
export function buildComments({subject,collection=trialCollection,stateDir='.reader/cache',blocked=[],hidden=[],read:transport,now,receipt}){
  subject=canonicalSubject(subject)
  const {name,previous}=discussionState(stateDir,subject,collection)
  if(receipt&&makeRenderer(collection).identity(receipt))previous.ledger=[receipt,...(previous.ledger??[])]
  const rules=moderation(stateDir,{blocked,hidden})
  const result=build({subject,collection,read:transport,now,previous,...rules})
  savePrivate(stateDir,name,{...result.snapshot,ledger:result.ledger,review:result.review})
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
