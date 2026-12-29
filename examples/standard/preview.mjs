import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {canonicalSubject} from '../../src/subject.mjs'
import {readDiscussion} from '../../src/interop/index.mjs'
import {renderDiscussion} from '../../src/interop/discussion.mjs'
import {moderation} from '../../src/moderation.mjs'

// Deliberately synthetic identifiers. This tool cannot sign in or publish.
const owner='did:plc:abcdefghijklmnopqrstuvwx'
const reader='did:plc:bcdefghijklmnopqrstuvwxy'
const publication='at://'+owner+'/site.standard.publication/3mukckkmwhu2u'
const document='at://'+owner+'/site.standard.document/3mukckkmwhu2v'
const leaf='pub.leaflet.comment'
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function title(s){
  const value=s.match(/^---\r?\ntitle: ("[^\n]+")\r?\n/)?.[1]
  if(!value)throw Error('Expected quoted litedown title')
  const name=JSON.parse(value)
  if(!name.trim()||Buffer.byteLength(name)>5000||[...new Intl.Segmenter().segment(name)].length>500)
    throw Error('Invalid title')
  return name
}
export function plan({origin,path,home,article,staged,now=Date.now()}){
  if(new URL(origin).origin!==origin||canonicalSubject(origin)!==origin+'/')throw Error('Invalid origin')
  const date=path.match(/^\/posts\/(\d{4}-\d{2}-\d{2})-[\w-]+\/$/)?.[1]
  const publishedAt=date+'T00:00:00.000Z'
  if(!date||!article.split('---')[1]?.split(/\r?\n/).includes('date: '+date)||
    new Date(publishedAt).toISOString()!==publishedAt||Date.parse(publishedAt)>now||
    !staged.includes('data-subject="'+origin+path+'"'))throw Error('Expected a released post with a matching URL and date')
  return {
    publication:{uri:publication,value:{$type:'site.standard.publication',url:origin,name:title(home)}},
    document:{uri:document,value:{$type:'site.standard.document',site:publication,path,title:title(article),publishedAt}}
  }
}

export function preview(blog,slug){
  if(!/^\d{4}-\d{2}-\d{2}-[\w-]+$/.test(slug))throw Error('Invalid slug')
  const path='/posts/'+slug+'/'
  const load=file=>readFileSync(join(blog,file),'utf8')
  const origin=new URL(JSON.parse(load('_site/oauth-client-metadata.json')).client_uri).origin
  const records=plan({origin,path,home:load('index.Rmd'),article:load(path+'index.Rmd'),staged:load('_site'+path+'index.html')})
  mkdirSync('.reader',{recursive:true})
  const root=mkdtempSync('.reader/standard-')
  const save=(file,data)=>writeFileSync(join(root,file),data)
  mkdirSync(join(root,'.well-known'))
  mkdirSync(join(root,path),{recursive:true})
  save('.well-known/site.standard.publication',publication)
  save('records.json',JSON.stringify(records,null,2))
  save('discussions.json',JSON.stringify({[path]:{document}},null,2))
  const rows=new Map(Object.values(records).map(r=>[r.uri,r]))
  const parent='at://'+reader+'/'+leaf+'/3mukckkmwhu2w'
  const reply='at://'+owner+'/'+leaf+'/3mukckkmwhu2x'
  for(const [uri,plaintext] of [[parent,'Example comment from a reader.'],[reply,'Example reply from the author.']]){
    rows.set(uri,{uri,cid:'bafyreia'+'a'.repeat(51),value:{$type:leaf,subject:document,plaintext,
      createdAt:records.document.value.publishedAt,...(uri===reply?{reply:{parent}}:{})}})
  }
  const api={
    fetchRecord:uri=>rows.get(uri),hiddenFor:()=>[],
    backlinks:(target,source)=>target===document&&source===leaf+':subject'?[reply,parent]:[],
    verify:did=>did===owner?'author.example.org':'reader.example.org'
  }
  const {items}=readDiscussion({subject:origin+path,document,rules:moderation(root)},api)
  if(items.length!==2||items[1].parent!==parent)throw Error('Thread failed validation')
  const heading=escape(records.document.value.title)
  save(path+'index.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${heading}</title><link rel="site.standard.document" href="${document}">
<style>body{max-width:43rem;margin:auto;padding:1rem;font:1rem/1.6 system-ui;overflow-wrap:anywhere;background:#211b11;color:#eee8dc}header{color:#8accc3}article{border-top:1px solid #625641;padding-top:1rem}</style>
</head><body><strong>Local preview · simulated records</strong><h1>${heading}</h1>
<p>${escape(records.publication.value.name)} · ${records.document.value.publishedAt.slice(0,10)}</p>
<h2>Discussion elsewhere</h2>${renderDiscussion(items)}</body></html>`)
  return join(root,path,'index.html')
}

if(import.meta.main)console.log(preview(process.argv[2]??'../website',process.argv[3]??'2026-11-29-housing_addendum_zoning'))
