import {buildComments} from '../index.mjs'
import {moderation} from '../moderation.mjs'
import {readDiscussion} from './index.mjs'
import {renderDiscussion} from './discussion.mjs'

export {readDiscussion,renderDiscussion,moderation}

// Keep native HTML, reply metadata and the existing snapshot contract intact.
export function buildDiscussion({document,post,...options}){
  const result=buildComments(options)
  if(!document&&!post)return {...result,status:{}}
  const rules=moderation(options.stateDir??'.reader/cache',options)
  const {items,status}=readDiscussion({subject:result.snapshot.subject,document,post,rules})
  const extra=items.length?'<section class="external-discussion"><h2>Discussion elsewhere</h2>'+
    '<p>Read-only replies from the last site build.</p>'+renderDiscussion(items)+'</section>':''
  return {...result,html:result.html+extra,status}
}
