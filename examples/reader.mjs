import {moderation,savePrivate} from '../src/moderation.mjs'
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {identity} from '../src/render.mjs'
import {build} from '../src/reader.mjs'
import post from './oauth/subject.json' with {type:'json'}

export function run({subject=post.subject,receipt}={}){
  const root=subject===post.subject?'.reader/':'.reader/posts/'+encodeURIComponent(subject)+'/'
  mkdirSync(root+'public',{recursive:true})
  const read=name=>readFileSync(root+name,'utf8')
  for(const name of ['blocklist.txt','hidden.txt']){
    try{writeFileSync('.reader/'+name,'',{flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e}
  }
  function save(name,data){
    writeFileSync(root+name+'.tmp',data)
    renameSync(root+name+'.tmp',root+name)
  }
  let previous={}
  try{previous=JSON.parse(read('state.json'))}catch(e){if(e.code!=='ENOENT')throw e}
  if(previous.subject && (previous.subject!==subject||previous.version!==1))throw Error('Unexpected reader state')
  const rules=moderation('.reader')
  if(identity(receipt))previous.ledger=[receipt,...(previous.ledger??[])]
  const {html,ledger,snapshot,review}=build({subject,previous,...rules})
  savePrivate(root,'state.json',{...snapshot,ledger,review})
  save('public/comments.json',JSON.stringify(snapshot,null,2))
  save('public/index.html',html)
  return snapshot
}

if(import.meta.main){
  const snapshot=run()
  console.log('Comments:',snapshot.rows.length,'Cached:',snapshot.rows.filter(r=>r.stale).length,'Incomplete:',snapshot.incomplete)
}
