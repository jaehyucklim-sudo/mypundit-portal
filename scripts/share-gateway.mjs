import {createServer, request} from 'node:http';
import {pathToFileURL} from 'node:url';

// Share the existing running app without exposing the development checkout.
export function allowedSharePath(raw) {
  let path;
  try { path = decodeURIComponent(new URL(raw, 'http://local').pathname); } catch { return false; }
  if (path.includes('\\') || path.includes('%') || path.split('/').some(part => part.startsWith('.'))) return false;
  if (['/', '/index.html', '/admin', '/customer', '/local-api', '/local-mail.html', '/portal-date2.js', '/workbook-seed.json'].includes(path)) return true;
  return /^\/(?:src|pages|external|vendor|sub|uploaded|downloads)\//.test(path);
}

export function createShareGateway({upstreamPort = 4173} = {}) {
  return createServer((req, res) => {
    const baseHeaders = {'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff'};
    if (!allowedSharePath(req.url)) { res.writeHead(404, baseHeaders); return res.end('Not found'); }
    const host = String(req.headers.host || '');
    if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) { res.writeHead(400, baseHeaders); return res.end(); }
    const remote = !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const origin = `${remote ? 'https' : 'http'}://${host}`;
    const headers = {...req.headers, 'accept-encoding': 'identity'};
    delete headers.connection;
    const upstream = request({hostname: '127.0.0.1', port: upstreamPort, path: req.url, method: req.method, headers}, incoming => {
      const outgoing = {...incoming.headers, ...baseHeaders};
      delete outgoing.connection;
      if (remote && outgoing['set-cookie']) outgoing['set-cookie'] = outgoing['set-cookie'].map(cookie => /;\s*Secure/i.test(cookie) ? cookie : cookie + '; Secure');
      // Existing saved messages contain loopback links. Present them at the shared origin.
      if (/(application\/json|text\/html)/i.test(String(outgoing['content-type'])) && req.method !== 'HEAD') {
        const chunks = [];
        incoming.on('data', chunk => chunks.push(chunk));
        incoming.on('end', () => {
          const body = Buffer.from(Buffer.concat(chunks).toString('utf8').replace(/http:\/\/(?:localhost|127\.0\.0\.1):4173(?=[/"\\\s]|$)/g, origin));
          delete outgoing['transfer-encoding'];
          delete outgoing.etag;
          outgoing['content-length'] = body.length;
          res.writeHead(incoming.statusCode, outgoing); res.end(body);
        });
        incoming.on('error', () => res.destroy());
      } else {
        res.writeHead(incoming.statusCode, outgoing); incoming.pipe(res);
      }
    });
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502, {...baseHeaders, 'Content-Type': 'text/plain; charset=utf-8'}); res.end('로컬 서버에 연결할 수 없습니다.'); });
    req.on('aborted', () => upstream.destroy());
    req.pipe(upstream);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.MYPUNDIT_SHARE_PORT || 4175);
  createShareGateway().listen(port, '127.0.0.1', () => console.log(`Mypundit share gateway: http://127.0.0.1:${port}`));
}
