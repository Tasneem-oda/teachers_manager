# نفس سلوك Cloudflare تقريبًا: /students ← students.html
import http.server, os, sys
os.chdir(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        if self.path.split('?')[0].endswith('sw.js'): self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def do_GET(self):
        p = self.path.split('?')[0]
        if p != '/' and '.' not in p.rsplit('/', 1)[-1] and os.path.exists('.' + p + '.html'): self.path = p + '.html'
        return super().do_GET()
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2])), H).serve_forever()
