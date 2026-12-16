import {cp, mkdir} from 'node:fs/promises';
await mkdir('dist', {recursive:true});
for (const file of ['index.html','manifest.webmanifest','style.css','game.js','audio.js','sw.js','assets']) {
  await cp(file, 'dist/' + file, {recursive:true});
}
console.log('可将 dist 文件夹中的内容部署到 HTTPS 静态站点。');
