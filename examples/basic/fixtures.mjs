// Synthetic records and network responses for a repeatable, offline example.
export const subject='https://fieldnotes.example/coast/low-tide/'
export const collection='org.example.comment'
const people=['robin','fern','rowan']
const rows=people.map((name,i)=>{
  const did='did:plc:'+String.fromCharCode(97+i).repeat(24)
  const key='3mukckkmwhu2'+'abc'[i]
  return {did,handle:name+'.example.org',rkey:key,collection,
    uri:'at://'+did+'/'+collection+'/'+key,cid:'bafyreia'+'abc'[i].repeat(50)+'a',
    value:{$type:collection,subject,createdAt:'2026-04-09T1'+i+':12:00Z',text:[
      'How close did you have to get to pick up the bubbles?',
      'About a hand’s width. I used the edge of a rock to shelter the mic from the wind.',
      'I tried this at the harbour this morning. The mussel beds make a similar sound!'
    ][i]}}
})
rows[1].value.parent={uri:rows[0].uri,cid:rows[0].cid}

export const fixtureRead=(host,path,params)=>fixtureFor(subject,host,path,params)

export function fixtureFor(target,host,path,params){
  if(path.endsWith('getBacklinks')){
    if(params.subject!==target||params.source!==collection+':subject')throw Error('Incorrect example query')
    return [200,{records:rows.map(({did,rkey,collection})=>({did,rkey,collection}))}]
  }
  if(host==='plc.directory'){
    const {did,handle}=rows.find(row=>'/'+row.did===path)
    return [200,{id:did,alsoKnownAs:['at://'+handle],service:[
      {id:'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:'https://records.example.org'}
    ]}]
  }
  if(path==='/resolve-handle')return [200,{did:rows.find(row=>row.handle===host).did}]
  if(path.endsWith('getRecord')){
    const row=rows.find(r=>r.did===params.repo&&r.rkey===params.rkey)
    return [200,{...row,value:{...row.value,subject:target}}]
  }
  throw Error('Unexpected public read')
}
