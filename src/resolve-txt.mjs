// Run within the same wall-clock budget as HTTPS lookups.
import {Resolver} from 'node:dns/promises'
import {validHandle} from './handle.mjs'
const handle=process.argv[2]
if(!validHandle(handle))process.exit(1)
try{
  const answers=await new Resolver({timeout:1500,tries:1}).resolveTxt('_atproto.'+handle+'.')
  const records=answers.map(parts=>parts.join('')).filter(s=>s.startsWith('did='))
  if(records.length>1)process.exit(2)
  if(records.length)process.stdout.write(records[0].slice(4))
}catch{ /* Try the HTTPS well-known method. */ }
