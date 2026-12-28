"""Public positive control. All destinations are fixed, including the PDS."""
import json, subprocess, urllib.parse
def get(url):
    data=subprocess.check_output(['curl','-fsS','--max-time','8','--max-filesize','65536',
        '--proto','=https','-A','Blog comment research (https://github.com/CathalByrneGit)',
        '-H','Origin: https://cathalbyrnegit.github.io','-w','\n%header{access-control-allow-origin}',url])
    body, cors=data.rsplit(b'\n',1)
    print(urllib.parse.urlsplit(url).hostname,'CORS',cors.decode())
    return json.loads(body)
collection='community.lexicon.bookmarks.bookmark'
subject='https://atproto.com/'
did='did:plc:7gm5ejhut7kia2kzglqfew5b'
key='3mukckkmwhu2u'
pds='https://inkcap.us-east.host.bsky.network'
def query(**kw):
    return get('https://constellation.microcosm.blue/xrpc/blue.microcosm.links.getBacklinks?'+urllib.parse.urlencode(dict(subject=subject,source=collection+':subject',limit=kw.pop('limit',2),**kw)))
page=query()
print('total',page['total'])
if page.get('cursor'):
    print('second page differs',query(cursor=page['cursor'])['records']!=page['records'])
assert any(x['did']==did and x['collection']==collection and x['rkey']==key for x in query(did=did,limit=100)['records'])
doc=get('https://plc.directory/'+did)
assert doc['id']==did and any(s['type']=='AtprotoPersonalDataServer' and s['id']=='#atproto_pds' and s['serviceEndpoint']==pds for s in doc['service'])
r=get(pds+'/xrpc/com.atproto.repo.getRecord?'+urllib.parse.urlencode(dict(repo=did,collection=collection,rkey=key)))
assert r['uri']==f'at://{did}/{collection}/{key}' and r['value']['$type']==collection and r['value']['subject']==subject
print(r['uri'],r['cid'],r['value']['subject'])
