const $=id=>document.getElementById(id)
const ticket=location.hash.slice(1)
const callback=location.pathname==='/callback'?location.search:null
history.replaceState(null,'','/')
const main=document.querySelector('main')
const message=text=>$('message').textContent=text
const help={
  open:'Show verified comments unless hidden or blocked.',
  first:'Approve an author once to show their comments across this site. You can also approve one version only.',
  manual:'Approve each comment and each edit before it appears.',
  closed:'Keep the visible discussion. New comments and edits stay out until you reopen it.'
}
let filter='All',data
function element(tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
function button(label,click,style=''){
  const node=element('button',label)
  node.onclick=click
  node.className=style
  return node
}
async function request(path,body={}){
  const result=await fetch(path,{method:'POST',redirect:'error',credentials:'omit',
    headers:{Authorization:'Bearer '+sessionStorage.getItem('access'),'Content-Type':'application/json'},
    body:JSON.stringify(body)})
  if(!result.ok)throw Error()
  return result.json()
}
function lock(){
  sessionStorage.clear()
  main.hidden=$('logout').hidden=true
  $('queue').replaceChildren()
  $('rules').replaceChildren()
  message('Dashboard locked. Restart the local dashboard for a fresh link.')
}
async function update(action,id){
  main.inert=true
  try{
    data=await request(action?'/decision':'/queue',{action,id})
    message(action?'Saved privately. Rebuild your site to update published pages.':'Private queue · '+data.items.length+' comments')
    draw()
  }catch{message('Could not update. Refresh the queue or restart the dashboard.')}
  finally{main.inert=false}
}
function draw(){
  main.hidden=$('logout').hidden=false
  const {rules,items}=data
  $('policy').value=rules.policy
  $('explain').textContent=help[rules.policy]
  const nav=document.querySelector('nav')
  nav.replaceChildren()
  const queue=$('queue')
  queue.replaceChildren()
  for(const name of ['All','Pending','Reported','Visible','Hidden']){
    const rows=items.filter(row=>name==='All'||(name==='Reported'?row.reported:name==='Hidden'?['Hidden','Blocked','Parent hidden'].includes(row.status):row.status===name))
    const tab=button(name+' · '+rows.length,()=>{filter=name;draw()})
    tab.setAttribute('aria-pressed',String(filter===name))
    nav.append(tab)
    if(filter!==name)continue
    for(const row of rows){
      const card=element('article','')
      card.append(element('small',row.subject),element('strong',(row.handle?'@'+row.handle:'Unverified account')+' · '+row.status+(row.reported?' · Reported':'')))
      card.append(element('small',(row.depth?'Reply · ':'')+new Date(row.createdAt).toUTCString()))
      card.append(element('p',row.text))
      const actions=element('div','')
      actions.className='actions'
      const add=(label,action,style='')=>actions.append(button(label,()=>update(action,row.id),style))
      if(row.status==='Pending'&&rules.policy!=='closed'){
        add('Approve version','approve','primary')
        if(rules.policy==='first')add('Approve author','trust')
      }
      if(row.reported)add('Dismiss report','dismiss')
      if(rules.hidden.includes(row.uri))actions.append(button('Restore',()=>update('restore',row.uri)))
      else add('Hide comment','hide')
      if(row.depth)add('Hide conversation','thread')
      if(rules.blocked.includes(row.did))actions.append(button('Unblock author',()=>update('unblock',row.did)))
      else add('Block author','block','danger')
      card.append(actions)
      queue.append(card)
    }
    if(!rows.length)queue.append(element('p','No comments in this view.'))
  }
  $('rules').replaceChildren()
  for(const [list,label,action] of [['blocked','Unblock','unblock'],['hidden','Restore','restore'],['trusted','Remove author approval','untrust'],['approved','Revoke approval','revoke']]){
    for(const id of rules[list]){
      const group=element('div','')
      group.className='rules'
      group.append(element('small',id),button(label,()=>update(action,id)))
      $('rules').append(group)
    }
  }
  if(!$('rules').childElementCount)$('rules').append(element('p','No dashboard decisions yet.'))
}
$('reload').onclick=()=>update()
$('logout').onclick=async()=>{try{await request('/logout')}finally{lock()}}
$('policy').onchange=()=>update('policy',$('policy').value)
async function start(){
  if(ticket)sessionStorage.setItem('access',ticket)
  if(ticket||callback){
    const login=await request('/login',{callback})
    if(login.redirect){location.replace(login.redirect);return}
    sessionStorage.setItem('access',login.session)
  }
  if(!sessionStorage.getItem('access'))return lock()
  await update()
}
start().catch(lock)
