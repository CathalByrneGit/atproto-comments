import {moderation} from '../../src/moderation.mjs'
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {render,identity,clean} from '../../src/render.mjs'
import post from '../oauth/subject.json' with {type:'json'}

const start='<!-- discussion:start -->',end='<!-- discussion:end -->'
const css=`
/* Keep the reading column, but paint the page beyond its edges. */
@media screen {
  html::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    background: var(--bg) radial-gradient(var(--dot) 1px, transparent 1px) 0 0 / 16px 16px;
    filter: var(--invert-filter, none);
    pointer-events: none;
  }
  body { background: transparent !important; }
}
#discussion { margin-inline: 1rem !important; }
#discussion article { margin: 0; }
#discussion header { padding: 0; }
/* Preview only. A long word in the first housing analysis overflows at 375px. */
@media (max-width: 480px) { main { overflow-wrap: anywhere; } }
#discussion { margin: 3rem 0 2rem; border-top: 2px solid var(--teal); overflow-wrap: anywhere; }
#discussion h2 { font-size: 1.5rem; margin: 1.25rem 0; }
#discussion article { padding: 1rem 0; border-top: 1px solid var(--border); }
#discussion bdi, #discussion small { font: 500 .9rem/1.5 Jost, sans-serif; color: var(--teal); }
#discussion header { display:flex; flex-wrap:wrap; align-items:baseline; gap:.3rem 1rem; text-align:left; margin:0; }
#discussion header bdi { font-size:1.08rem; font-weight:700; }
#discussion time, #discussion details, #discussion .note { font: .9rem/1.5 Jost,sans-serif; }
#discussion summary { cursor:pointer; color:var(--teal); }
#discussion article.reply { border-left:2px solid var(--border) !important; padding-left:.75rem; margin-left:min(3vw,1.5rem); }
#discussion article.depth-2 { margin-left:min(6vw,3rem); }
#discussion article.depth-3 { margin-left:min(9vw,4.5rem); }
#discussion button.reply-action { padding:.1rem 0; font-size:.95rem; border:0; background:transparent; text-decoration:underline; text-underline-offset:.2rem; }
#discussion .composer { margin:1.4rem 0; border-top:1px solid var(--border); padding-top:1rem; }
#discussion button, #discussion input, #discussion textarea { box-sizing:border-box; max-width:100%; font:1rem/1.4 Jost,sans-serif; padding:.55rem .85rem; border:1px solid var(--teal); border-radius:.25rem; background:var(--bg); color:var(--text); margin:.35rem .4rem .35rem 0; }
#discussion textarea { display:block; width:100%; resize:vertical; }
#discussion button { cursor:pointer; color:var(--teal); }
#discussion button.primary { color:white; background:var(--teal); }
#discussion button:disabled { opacity:.6; cursor:default; }
#discussion [hidden] { display:none !important; }
#discussion p { white-space: pre-wrap; text-align: start; margin: .6rem 0; }
`

export function inject(html,subject,snapshot,blocked,hidden,now=Date.now(),rules={}){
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
  const block=`${start}
<section id="discussion" aria-labelledby="discussion-title" data-subject="${subject}" data-policy="${rules.policy??'open'}">
<h2 id="discussion-title">Comments</h2>
<div id="comment-list">${notice}${articles||'<p>No comments in this local snapshot.</p>'}</div>
</section>
${end}`
  if(html.includes(start)&&html.includes(end))return html.replace(/<!-- discussion:start -->[\s\S]*?<!-- discussion:end -->/,()=>block)
  if(!html.includes('<footer>'))throw Error('Missing litedown footer')
  return html.replace('<footer>',()=>block+'\n<footer>')
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const site=process.argv[2]
  const read=path=>readFileSync(path,'utf8')
  const rules=moderation('.reader')
  const {blocked,hidden}=rules
  const snapshot=JSON.parse(read('.reader/public/comments.json'))
  const style=join(site,'assets/style.css')
  const marker='/* Local preview additions */'
  writeFileSync(style,read(style).split(marker)[0].trimEnd()+'\n'+marker+css)
  for(const entry of readdirSync(join(site,'posts'),{withFileTypes:true})){
    if(!entry.isDirectory()||!/^[-\w]+$/.test(entry.name))continue
    const subject=new URL('/posts/'+entry.name+'/',post.subject).href
    const path=join(site,'posts',entry.name,'index.html')
    writeFileSync(path,inject(read(path),subject,snapshot,blocked,hidden,Date.now(),rules))
  }
}
