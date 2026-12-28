import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {identity} from '../src/render.mjs'
import {build} from '../src/reader.mjs'
import post from './oauth/subject.json' with {type:'json'}

export function run({subject=post.subject,receipt}={}){
  const root=subject===post.subject?'.reader/':'.reader/posts/'+encodeURIComponent(subject)+'/'
  mkdirSync(root+'public',{recursive:true})
  const read=name=>readFileSync(root+name,'utf8')
  function list(name){
    try{writeFileSync('.reader/'+name,'',{flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e}
    return new Set(readFileSync('.reader/'+name,'utf8').split('\n').map(s=>s.trim()).filter(Boolean))
  }
  function save(name,data){
    writeFileSync(root+name+'.tmp',data)
    renameSync(root+name+'.tmp',root+name)
  }
  let previous={}
  try{previous=JSON.parse(read('state.json'))}catch(e){if(e.code!=='ENOENT')throw e}
  if(previous.subject && (previous.subject!==subject||previous.version!==1))throw Error('Unexpected reader state')
  const blocked=list('blocklist.txt'),hidden=list('hidden.txt')
  if(identity(receipt))previous.ledger=[receipt,...(previous.ledger??[])]
  const {html,ledger,snapshot}=build({subject,previous,blocked,hidden})
  save('state.json',JSON.stringify({...snapshot,ledger},null,2))
  save('public/comments.json',JSON.stringify(snapshot,null,2))
  save('public/index.html',html)
  return snapshot
}

if(import.meta.main){
  const snapshot=run()
  console.log('Comments:',snapshot.rows.length,'Cached:',snapshot.rows.filter(r=>r.stale).length,'Incomplete:',snapshot.incomplete)
}
