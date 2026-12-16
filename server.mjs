import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {networkInterfaces} from 'node:os';

const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.txt':'text/plain; charset=utf-8'};
const lan = process.argv.includes('--lan');
const port = Number(process.env.PORT || (lan ? 4174 : 4173));
createServer(async (req, res) => {
  const path = req.url.split('?')[0].replace(/^\/$/, '/index.html');
  if (!/^\/(index\.html|style\.css|audio\.js|game\.js|sw\.js|manifest\.webmanifest|assets\/(?:voice\/|words\/)?[\w-]+\.\w+)$/.test(path)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL('.' + path, import.meta.url));
    res.writeHead(200, {'Content-Type':types[extname(path)],'Cache-Control':'no-cache'});
    res.end(data);
  } catch { res.writeHead(404).end() }
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('喵喵识字 http://127.0.0.1:' + port);
  if (lan) {
    for (const addr of Object.values(networkInterfaces()).flat()) {
      if (!addr.internal && addr.family === 'IPv4') console.log('平板访问 http://' + addr.address + ':' + port);
    }
  }
});
