import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {moderation} from '../../src/moderation.mjs'
import {readDiscussion} from '../../src/interop/index.mjs'
import {renderDiscussion} from '../../src/interop/discussion.mjs'

export function external(subject,{document,post},rules,api){
  const {items,status}=readDiscussion({subject,document,post,rules},api)
  for(const [source,result] of Object.entries(status)){
    if(result!=='ok')console.warn('Discussion source',source,result)
  }
  return renderDiscussion(items)
}

export function install(root,state,origin,bindings,api){
  const rules=moderation(state)
  for(const [path,binding] of Object.entries(bindings)){
    if(!/^\/posts\/[\w-]+\/$/.test(path))throw Error('Invalid article path')
    const file=join(root,path,'index.html'),subject=origin+path
    const html=readFileSync(file,'utf8').replace(/<!-- external:start -->[\s\S]*?<!-- external:end -->/g,'')
    if(!html.includes('data-subject="'+subject+'"')||!html.includes('<!-- discussion:end -->'))throw Error('Missing released discussion')
    let content=''
    try{content=external(subject,binding,rules,api)}catch{console.warn('External discussion unavailable for',path)}
    const section=content?'<!-- external:start --><section class="external-discussion"><h2>Discussion elsewhere</h2><p>Read-only replies from the last site build.</p>'+content+'</section><!-- external:end -->':''
    writeFileSync(file,html.replace('<!-- discussion:end -->',marker=>marker+section))
  }
}
if(import.meta.main){
  const [root,state,origin,file]=process.argv.slice(2)
  install(root,state,origin,JSON.parse(readFileSync(file,'utf8')))
}
