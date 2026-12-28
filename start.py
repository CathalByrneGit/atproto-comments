from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import webbrowser
class Local(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        files={'/':('index.html','text/html; charset=utf-8'),'/bundle.js':('bundle.js','application/javascript')}
        if self.headers.get('Host')!=host or self.path not in files:
            return self.send_error(404)
        name,mime=files[self.path]
        data=(Path(__file__).resolve().parent/name).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src https://eurosky.social https://bsky.social https://plc.directory https://constellation.microcosm.blue; base-uri 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)
with ThreadingHTTPServer(('127.0.0.1',0),Local) as server:
    host='127.0.0.1:'+str(server.server_port)
    url='http://'+host+'/'
    print('Open',url,'and leave this window open. Press Ctrl+C after sign-out.',flush=True)
    webbrowser.open(url)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
