"""One anonymous HTTPS GET. The caller also bounds process time and bytes."""
import http.client
import ipaddress
import json
import re
import socket
import ssl
import sys

research = sys.argv[1:2] == ['--research']
host, path, query = sys.argv[2:] if research else sys.argv[1:]
if len(host) > 253 or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}', host):
    sys.exit(1)
if not (
    (research and (
        (host == 'dns.google' and path == '/resolve')
        or (host == 'bsky.network' and path == '/xrpc/com.atproto.sync.listReposByCollection')
        or (host == 'public.api.bsky.app' and path == '/xrpc/app.bsky.feed.getPostThread')
        or path == '/xrpc/com.atproto.repo.listRecords'
    ))
    or (host == 'constellation.microcosm.blue' and path == '/xrpc/blue.microcosm.links.getBacklinks')
    or (host == 'plc.directory' and re.fullmatch('/did:plc:[a-z2-7]{24}', path))
    or path in ('/.well-known/did.json', '/.well-known/atproto-did',
                '/.well-known/oauth-protected-resource', '/.well-known/oauth-authorization-server',
                '/xrpc/com.atproto.repo.getRecord')
):
    sys.exit(1)

addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
for *_, addr in addresses:
    ip = ipaddress.ip_address(addr[0])
    if (not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback
            or ip.is_link_local or getattr(ip, 'ipv4_mapped', None)
            or (ip.version == 6 and (ip.sixtofour or ip.teredo
                or ip in ipaddress.ip_network('64:ff9b::/96')))):
        sys.exit(1)

# Connect to a checked numeric address. Preserve SNI and certificate checks.
family, kind, proto, _, addr = sorted(addresses, key=lambda a: a[0] != socket.AF_INET)[0]
with socket.socket(family, kind, proto) as raw:
    raw.settimeout(4)
    raw.connect(addr)
    if raw.getpeername()[0] != addr[0]:
        sys.exit(1)
    conn = http.client.HTTPSConnection(host, timeout=4)
    conn.sock = ssl.create_default_context().wrap_socket(raw, server_hostname=host)
    conn.request('GET', path + ('?' + query if query else ''), headers={
        'User-Agent': 'atproto-comments (https://github.com/CathalByrneGit/atproto-comments)'})
    response = conn.getresponse()
    limit = 262144 if research or host == 'constellation.microcosm.blue' else 65536
    if response.status not in (200, 400, 404) or response.getheader('Content-Encoding', 'identity') != 'identity':
        sys.exit(1)
    data = response.read(limit + 1)
    if len(data) > limit:
        sys.exit(1)
    sys.setrecursionlimit(64)
    if path == '/.well-known/atproto-did':
        value = {'did': data.decode('ascii').strip()}
    else:
        value = json.loads(data)
    print(json.dumps([response.status, value], ensure_ascii=False, allow_nan=False))
