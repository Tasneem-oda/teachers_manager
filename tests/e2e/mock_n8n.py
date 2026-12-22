# سيرفر n8n وهمي للاختبار: بيسجّل كل طلب (POST/GET) ويرد بنجاح
import http.server, json, sys, threading
LOG = []
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'authorization, content-type')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def do_GET(self):
        if self.path == '/__log':
            b = json.dumps(LOG).encode(); self.send_response(200); self.cors(); self.send_header('content-type', 'application/json'); self.end_headers(); self.wfile.write(b); return
        if self.path == '/__reset':
            LOG.clear(); self.send_response(200); self.cors(); self.end_headers(); return
        self.send_response(404); self.end_headers()
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0)
        body = self.rfile.read(n).decode() if n else ''
        LOG.append({'path': self.path, 'auth': self.headers.get('authorization'), 'body': body})
        b = json.dumps({'success': True, 'data': {'ok': 1}}).encode()
        self.send_response(200); self.cors(); self.send_header('content-type', 'application/json'); self.end_headers(); self.wfile.write(b)
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
