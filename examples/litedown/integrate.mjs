import {moderation,savePrivate} from '../../src/moderation.mjs'
import {readFileSync,writeFileSync,readdirSync,existsSync,realpathSync,lstatSync,mkdirSync} from 'node:fs'
import {join,relative,sep} from 'node:path'
import {makeRenderer,collection as trial} from '../../src/render.mjs'
import post from '../oauth/subject.json' with {type:'json'}
import {parseArgs} from 'node:util'
import {buildComments,canonicalSubject} from '../../src/index.mjs'

const start='<!-- discussion:start -->',end='<!-- discussion:end -->'
export function inject(html,subject,snapshot,blocked,hidden,now=Date.now(),rules={}){
  const {render,identity,clean}=makeRenderer(rules.collection)
  const matched=snapshot?.version===1 && snapshot.subject===subject
  const rows=new Map()
  if(matched)for(const row of snapshot.rows){
    const author=identity(row?.uri)
    if(!author||blocked.has(author.did)||hidden.has(row.uri))continue
    if(!Number.isSafeInteger(row.verifiedAt)||row.verifiedAt>now||now-row.verifiedAt>=7*86400000)continue
    if(rules.accepts&&!rules.accepts(row))continue
    if(clean(row.value,subject,now))rows.set(row.uri,row)
  }
  const articles=render([...rows.values()],subject,blocked,hidden,now)
  const notice=matched&&snapshot.incomplete?'<p>Some comments may be missing.</p>':''
  const content=rules.browser
    ? rules.policy==='open'?'<noscript>Enable JavaScript to read and post comments.</noscript>':'<p>Comments are closed.</p>'
    : notice+(articles||'<p>No comments yet.</p>')
  const block=`${start}
<section id="discussion" aria-labelledby="discussion-title" data-subject="${subject}" data-policy="${rules.policy??'open'}">
<h2 id="discussion-title">Comments</h2>
<div id="comment-list">${content}</div>
</section>
${end}`
  if(html.includes(start)||html.includes(end)){
    if(html.split(start).length!==2||html.split(end).length!==2||html.indexOf(start)>html.indexOf(end))
      throw Error('Ambiguous discussion markers')
    return html.replace(/<!-- discussion:start -->[\s\S]*?<!-- discussion:end -->/,()=>block)
  }
  const marker=html.includes('<footer>')?'<footer>':'</body>'
  if(!html.includes(marker))throw Error('Missing litedown page ending')
  return html.replace(marker,()=>block+'\n'+marker)
}


const read=path=>readFileSync(path,'utf8')
const style=read(new URL('./assets/comments.css',import.meta.url))
const slug=/^[A-Za-z0-9_-]+$/
export function siteBase(site){
  if(canonicalSubject(site)!==site||!site.endsWith('/')||!/^\/(?:[\w-]+\/)*$/.test(new URL(site).pathname))
    throw Error('Use an HTTPS site URL ending in / with simple path segments')
  return site
}

export async function integrate({site,posts,output,state,mode,moderation:initial,collection},transport){
  siteBase(site)
  if(!slug.test(posts)||!['live','demo','replica','browser'].includes(mode))throw Error('Invalid posts directory or mode')
  const root=realpathSync(output)
  mkdirSync(state,{recursive:true,mode:0o700})
  const rel=relative(root,realpathSync(state))
  if(rel!=='..'&&!rel.startsWith('..'+sep))throw Error('Keep private state outside the published directory')
  const dir=join(root,posts)
  if(lstatSync(dir).isSymbolicLink())throw Error('Refusing linked posts directory')
  if(initial&&!['open','manual','first'].includes(initial))throw Error('Initialize with open, manual or first')
  if(initial&&!existsSync(join(state,'moderation.json'))){
    savePrivate(state,'moderation.json',{policy:initial})
  }
  const rules=moderation(state)
  if(mode==='demo'){
    const fixture=await import('../basic/fixtures.mjs')
    if(site!=='https://fieldnotes.example/'||posts!=='posts')throw Error('Demo requires the sample site')
    collection=fixture.collection
    transport=(host,path,params)=>fixture.fixtureFor(site+'posts/low-tide/',host,path,params)
  }
  collection??=trial
  const today=new Date().toISOString().slice(0,10)
  const pages=[]
  // Check the entire staged list before sending any URL to the public index.
  const entries=readdirSync(dir,{withFileTypes:true}).filter(entry=>{
    if(entry.isSymbolicLink())throw Error('Remove symlinks from staged posts')
    if(!entry.isDirectory())return false
    const path=join(dir,entry.name,'index.html')
    if(!existsSync(path))return false
    if(!slug.test(entry.name)||!lstatSync(path).isFile())throw Error('Unsupported staged post path')
    if(/^\d{4}-\d\d-\d\d/.test(entry.name)&&entry.name.slice(0,10)>today)
      throw Error('Remove future posts from staging before adding comments')
    return true
  })
  for(const entry of entries){
    const path=join(dir,entry.name,'index.html')
    const subject=canonicalSubject(site+posts+'/'+entry.name+'/')
    const original=read(path)
    if(!original.includes('</head>'))throw Error('Missing page head')
    const page=mode==='browser'?original.replace(/<!-- external:start -->[\s\S]*?<!-- external:end -->/g,''):original
    const html=page.replace(/<style id="atproto-style">[\s\S]*?<\/style>\n?/g,'')
      .replace('</head>',()=>'<style id="atproto-style">'+style+'</style>\n</head>')
    let snapshot
    if(mode==='replica'){
      const folder=subject===post.subject?state:join(state,'posts',encodeURIComponent(subject))
      const file=join(folder,'public/comments.json')
      if(existsSync(file))snapshot=JSON.parse(read(file))
    }else if(mode!=='browser'){
      snapshot=buildComments({subject,collection,stateDir:state,read:transport}).snapshot
      if(snapshot.incomplete)console.warn('Incomplete discovery for '+subject)
    }
    writeFileSync(path,inject(html,subject,snapshot,rules.blocked,rules.hidden,Date.now(),{...rules,collection,browser:mode==='browser'}))
    pages.push(subject)
  }
  if(!pages.length)throw Error('No staged post pages found')
  if(mode==='live')savePrivate(state,'preview.json',{site,posts,collection,root,pages})
  console.log('Added discussions to '+pages.length+' posts ('+rules.policy+')')
}
if(import.meta.main){
  const options=Object.fromEntries(['site','posts','output','state','mode','moderation','collection'].map(key=>[key,{type:'string'}]))
  await integrate(parseArgs({options}).values)
}
