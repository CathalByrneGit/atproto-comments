import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {readText} from './moderation.mjs'

// A private ledger per canonical URL and collection, shared by builds and previews.
export function discussionState(stateDir,subject,collection){
  const key=createHash('sha256').update(JSON.stringify([collection,subject])).digest('hex')
  const name=key+'.json'
  return {name,previous:JSON.parse(readText(join(stateDir,name),'{}'))}
}
