import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

export const policies=['open','first','manual','closed']
export const version=row=>row.uri+'#'+row.cid
export const author=row=>row.uri.split('/')[2]

export function readText(path,fallback){
  try{return readFileSync(path,'utf8')}
  catch(error){if(error.code==='ENOENT')return fallback;throw error}
}

export function savePrivate(dir,name,value){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const temp=join(dir,randomUUID()+'.tmp')
  writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{mode:0o600})
  renameSync(temp,join(dir,name))
}

export function loadRules(dir){
  const rules=JSON.parse(readText(join(dir,'moderation.json'),'{}'))
  if(!rules||typeof rules!=='object'||Array.isArray(rules))throw Error('Invalid moderation settings')
  if(!Object.hasOwn(rules,'policy'))rules.policy='open'
  if(!policies.includes(rules.policy))throw Error('Invalid moderation policy')
  for(const key of ['blocked','hidden','approved','trusted','frozen']){
    if(!Object.hasOwn(rules,key))rules[key]=[]
    if(!Array.isArray(rules[key])||rules[key].some(item=>typeof item!=='string'))throw Error('Invalid moderation list')
  }
  return rules
}

export function moderation(dir,{blocked=[],hidden=[]}={}){
  const rules=loadRules(dir)
  const list=file=>readText(join(dir,file),'').split('\n').map(s=>s.trim()).filter(Boolean)
  const allowed=new Set(rules.policy==='closed'?rules.frozen:rules.approved)
  const trusted=new Set(rules.trusted)
  return {
    policy:rules.policy,
    blocked:new Set([...rules.blocked,...blocked,...list('blocklist.txt')]),
    hidden:new Set([...rules.hidden,...hidden,...list('hidden.txt')]),
    accepts:row=>rules.policy==='open'||allowed.has(version(row))||
      (rules.policy==='first'&&trusted.has(author(row)))
  }
}
