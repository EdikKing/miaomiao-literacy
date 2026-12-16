const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,hasTouch:true});
try{
 const c=browser;
 const p=await c.newPage(), errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 p.on('console',m=>{if (m.type()==='error')errors.push(m.text())});
 await p.addInitScript(()=>{
   window.measure={notes:0,voices:[],musicGain:null};
   const create=AudioContext.prototype.createGain;
   AudioContext.prototype.createGain=function(){
     const g=create.call(this);
     if (!measure.musicGain) measure.musicGain=g;
     return g;
   }
   const osc=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(...args){measure.notes++;return osc.apply(this,args)};
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){measure.voices.push(this.buffer.duration);return start.apply(this,args)};
 });
 await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/');
 await p.evaluate(()=>navigator.serviceWorker.ready);
 await p.waitForFunction(()=>navigator.serviceWorker.controller!=null);
 let session=await c.newCDPSession(p);
 assert.deepEqual((await session.send('Page.getInstallabilityErrors')).installabilityErrors, []);
 const count=await p.evaluate(async()=> (await (await caches.open((await caches.keys())[0])).keys()).length);
 console.log('cached',count);assert.equal(count,219);
 assert.deepEqual(await p.evaluate(()=>[
   catalog.length, ...catalog.map(c=>c.items.length), new Set(ids).size, new Set(Object.values(words)).size
 ]),[10,...Array(10).fill(10),100,100]);
 await c.setOffline(true);
 await p.reload({waitUntil:'networkidle'});
 await p.waitForFunction(()=>document.fonts.status==='loaded');
 let issues=[];
 for(const [width,height] of [[1366,768],[1024,768],[768,1024],[820,1180],[800,1280],[600,900],[600,800],[900,900],[1024,1000],[720,1180],[375,667],[1180,820],[1440,900],[1280,600],[1920,1080],[2560,1440],[3840,2160],[390,844],[1000,540],[640,480]]){
  await p.setViewportSize({width,height});
  const overlaps=await p.evaluate(()=>{
    const els=['.logo','.meter','.tools','h1','#subject','#listen','#answers','#hint','#choose'];
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    let problems=[];
    els.forEach((s,i)=>{
      const a=rect(s);
      if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)problems.push(s+' clipped');
      els.slice(i+1).forEach(t=>{
        if (s==='#subject' && t==='#listen') return;
        let b=rect(t);
        if(a.left<b.right && a.right>b.left && a.bottom>b.top && a.top<b.bottom)problems.push(s+'+'+t);
      })
    });
    return problems;
  });if(overlaps.length) issues.push([width,height,overlaps]);
 }
 console.log('layout',issues);
 await p.setViewportSize({width:1024,height:768});
 const tap=sel=>p.locator(sel).tap();
 await tap('#listen');
 await p.waitForFunction(()=>measure.voices.length>0);
 await p.waitForTimeout(2200);
 let stats=()=>p.evaluate(()=>({gain:measure.musicGain.gain.value,voices:measure.voices,notes:measure.notes}));
 console.log('play',await stats());assert((await stats()).notes>2);
 await tap('#music');await p.waitForTimeout(800);const mute=await stats();
 await p.waitForTimeout(320); assert.equal(mute.notes,(await stats()).notes); assert(mute.gain<.001);
 await tap('#music');
 await tap('[data-word="hill"]');
 assert.equal(await p.locator('h1').innerText(),'再试一试');
 await tap('[data-word="flower"]');
 assert.equal(await p.locator('.clue').innerText(),'猫');
 const round=[];
 for(let i=0;i<5;i++){
   const key=await p.locator('#subject').getAttribute('src').then(s=>s.split('/').pop().split('.')[0]);
   round.push(key);
   await tap('[data-word="'+key+'"]');
   assert.equal(await p.locator('#score').innerText(),String(i+1));

   await p.waitForTimeout(2000);
 }
 assert.equal(new Set(round).size,5);
 await p.waitForTimeout(250);

 assert.equal(await p.locator('#review button').count(),5);
 await tap('#review button:first-child');
 await tap('#next');await tap('#hint');
 assert(!round.includes(await p.locator('.clue').getAttribute('data-word')));
 await tap('#book');
 assert.equal(await p.locator('#library .earned').count(),5);
 await tap('#library button:last-child');
 await tap('.close'); await tap('#music');
 await p.reload({waitUntil:'networkidle'});
 assert.equal(await p.locator('#music').getAttribute('aria-pressed'),'false');
 await tap('#book');
 assert.equal(await p.locator('#library .earned').count(),5);
 const durations=await p.evaluate(async()=>{
  const ctx=new AudioContext();
  const audio=await Promise.all([...document.querySelectorAll('#library img')].map(async img=>{
    await img.decode();
    const bytes=await fetch(img.src.replace('/words/','/voice/').replace('.webp','.mp3')).then(r=>r.arrayBuffer());
    return (await ctx.decodeAudioData(bytes)).duration;
  }));
  return [audio.length,Math.min(...audio),Math.max(...audio)];
 });
 console.log('offline audio count, min/max',durations);
 assert.equal(durations[0],100);
 assert(durations[1]>1 && durations[2]<3);
 await p.locator('#filter').selectOption('水果');
 assert.equal(await p.locator('#library .word').count(),10);
 await tap('#library .word:first-child');
 await tap('#practice');
 assert.equal(await p.locator('#choose span').innerText(),'水果');
 for(let n=0;n<10;n++) {
   await tap('#choose');
   assert.equal(await p.locator('.topic').count(),10);
   await tap('.topic:nth-child('+(n+1)+')');
   const ok=await p.evaluate(n=>{
     const possible=catalog[n].items.map(item=>item[0]);
     return topic===catalog[n].name && new Set(questions).size===5 &&
      [...questions,...Array.from(answers.children, b=>b.dataset.word)].every(id=>possible.includes(id));
   },n);
   assert(ok,'wrong selection for group '+n);
 }
 await p.reload({waitUntil:'networkidle'});
 assert.equal(await p.locator('#choose span').innerText(),'数字');
 const seen=new Set();
 for(let k=0;k<2;k++) {
   for(let i=0;i<5;i++){
     const key=await p.evaluate(()=>questions[index]);
     assert(!seen.has(key));seen.add(key);
     await tap('[data-word="'+key+'"]');
     await p.waitForFunction(()=>!locked||finish.open);
   }
   if(!k)await tap('#next');
 }
 assert.equal(seen.size,10);
 await tap('#switchTopic');
 assert.match(await p.locator('.topic:last-child small').innerText(),/10 \/ 10/);
 await tap('#mix');
 assert.equal(await p.locator('#choose span').innerText(),'分类学习');
 await p.evaluate(()=>localStorage.setItem('miaomiao.learned',JSON.stringify(['cat','bird','car','boat','fruit'])));
 await p.reload({waitUntil:'networkidle'});
 await tap('#book');
 assert.equal(await p.locator('#library .earned').count(),5);
 await p.locator('#filter').selectOption('动物');
 assert.equal(await p.locator('#library .earned').count(),2);
 console.log('All categories, practice, two full rounds and migrated progress OK');
 // 模拟 iPad 上的媒体通道选择和无法恢复的 Web Audio，保持离线。
 await p.addInitScript(()=>{
   const session={type:'auto'};
   Object.defineProperty(navigator,'audioSession',{value:session});
   const Base=AudioContext;
   window.AudioContext=class extends Base {
     constructor(){super(); window.sessionAtStart=session.type}
     get state(){return 'interrupted'}
     resume(){return Promise.reject(new Error('Interrupted'))}
   };
   const play=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(){
     this.onplaying=()=>{window.playedUrl=this.currentSrc};
     return play.call(this);
   };
 });
 await p.reload({waitUntil:'networkidle'});
 await tap('#listen');
 await p.waitForFunction(()=>window.playedUrl);
 assert.equal(await p.evaluate(()=>window.sessionAtStart),'playback');
 assert.equal(await p.evaluate(()=>window.playedUrl.endsWith('/voice/'+questions[index]+'.mp3')),true);
 const probe=await p.evaluate(async()=>{
   const r=await fetch('assets/voice/cat.mp3',{headers:{Range:'bytes=0-1'}});
   return [r.status,r.headers.get('Content-Range'),(await r.arrayBuffer()).byteLength];
 });
 assert.equal(probe[0],206);
 assert.match(probe[1],/^bytes 0-1\/\d+$/);
 assert.equal(probe[2],2);
 console.log('Playback session, interrupted audio fallback and offline MP3 ranges OK');
 console.log('errors',errors);assert.equal(errors.length,0);
 assert.equal(issues.length,0);
} finally {await browser.close()}
})();


