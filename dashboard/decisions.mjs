import {readdirSync} from 'node:fs'
import {join} from 'node:path'
import {makeRenderer} from '../src/render.mjs'
import {author,version,loadRules,moderation,policies,readText,savePrivate} from '../src/moderation.mjs'

function discussions(dir){
  const files=readdirSync(dir).filter(name=>/^(?:state|[a-f0-9]{64})\.json$/.test(name))
  if(readdirSync(dir).includes('posts')){
    for(const entry of readdirSync(join(dir,'posts'),{withFileTypes:true})){
      if(entry.isDirectory())files.push(join('posts',entry.name,'state.json'))
    }
  }
  return files.map(file=>JSON.parse(readText(join(dir,file),'null'))).filter(Boolean)
}

// Reports are independent of owner decisions. They cannot hide content.
const reports=dir=>JSON.parse(readText(join(dir,'reports.json'),'[]'))
export function report(dir,row){
  const flagged=new Set(reports(dir))
  flagged.add(version(row))
  savePrivate(dir,'reports.json',[...flagged].slice(-1000))
}

export function overview(dir){
  const rules=loadRules(dir)
  const {blocked,hidden,accepts}=moderation(dir)
  const flagged=new Set(reports(dir))
  const items=[]
  for(const snapshot of discussions(dir)){
    const {subject,collection}=snapshot
    const {threads}=makeRenderer(collection)
    const rows=(snapshot.review??snapshot.rows).filter(row=>Date.now()-row.verifiedAt<7*86400000)
    const visible=new Set(threads(rows.filter(accepts),subject,blocked,hidden).map(({row})=>row.uri))
    const roots=new Map()
    for(const {row,depth} of threads(rows,subject,new Set(),new Set())){
      const did=author(row),id=version(row)
      const root=depth?roots.get(row.value.parent.uri):row.uri
      roots.set(row.uri,root)
      const status=blocked.has(did)?'Blocked':hidden.has(row.uri)?'Hidden':
        visible.has(row.uri)?'Visible':!accepts(row)?'Pending':'Parent hidden'
      items.push({id,did,uri:row.uri,subject,root,status,depth,reported:flagged.has(id),
        handle:row.handle,text:row.value.text,createdAt:row.value.createdAt})
    }
  }
  return {rules,items}
}

export function decide(dir,{action,id}){
  const {rules,items}=overview(dir)
  const row=items.find(r=>r.id===id)
  const add=(list,item)=>{if(!list.includes(item))list.push(item)}
  function remove(key){
    if(!rules[key].includes(id))throw Error('Unknown rule')
    rules[key]=rules[key].filter(value=>value!==id)
  }
  switch(action){
    case 'policy':
      if(!policies.includes(id))throw Error('Unknown policy')
      if(id==='closed'&&rules.policy!=='closed')rules.frozen=items.filter(r=>r.status==='Visible').map(r=>r.id)
      if(id!=='closed')rules.frozen=[]
      rules.policy=id
      break
    case 'restore':remove('hidden');break
    case 'unblock':remove('blocked');break
    case 'untrust':remove('trusted');break
    case 'revoke':remove('approved');break
    default:
      if(!row)throw Error('Comment no longer available')
      switch(action){
        case 'approve':
          if(!['manual','first'].includes(rules.policy))throw Error('Approval disabled')
          add(rules.approved,row.id)
          break
        case 'trust':
          if(rules.policy!=='first')throw Error('Trust disabled')
          add(rules.trusted,row.did)
          break
        case 'hide':add(rules.hidden,row.uri);break
        case 'thread':add(rules.hidden,row.root);break
        case 'block':add(rules.blocked,row.did);break
        case 'dismiss':
          savePrivate(dir,'reports.json',reports(dir).filter(v=>v!==id))
          return
        default:throw Error('Unknown decision')
      }
  }
  savePrivate(dir,'moderation.json',rules)
}
