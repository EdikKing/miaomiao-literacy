const entries = catalog.flatMap(group => group.items);
const words = Object.fromEntries(entries);
const examples = Object.fromEntries(entries.map(([id,,word]) => [id,word]));
const ids = entries.map(([id]) => id);
const topics = new Map(catalog.map(({name,items}) => [name,items.map(([id]) => id)]));
const topicOf = Object.fromEntries(catalog.flatMap(({name,items}) => items.map(([id]) => [id,name])));
const all = '全部';
const poolFor = name => topics.get(name) || ids;
const $ = selector => document.querySelector(selector);
const answers = $('#answers'), album = $('#album'), finish = $('#finish');
const stars = $('#stars'), music = $('#music'), picture = $('#picture');
const title = $('h1');
const picker = $('#topics'), filter = $('#filter');
const star = '<svg aria-hidden="true" class="star" viewBox="0 0 48 48"><use href="#star"/></svg>';
const total = 5;
let questions, index, locked, wrong, feedbackTimer, advanceTimer, activeWord;
function load(name, fallback) {
  try { return JSON.parse(localStorage.getItem('miaomiao.' + name)) ?? fallback }
  catch { return fallback }
}
function save(name, value) {
  try { localStorage.setItem('miaomiao.' + name, JSON.stringify(value)) }
  catch { /* Storage can be disabled. The game still runs in memory. */ }
}
const historyIds = load('learned', []);
const learned = new Set(ids.filter(id => Array.isArray(historyIds) && historyIds.includes(id)));
let topic = load('topic', all);
if (!topics.has(topic)) topic = all;
let musicOn = load('music', true);
function updateMusic() {
  music.setAttribute('aria-pressed', String(musicOn));
  music.title = musicOn ? '关闭背景音乐' : '打开背景音乐';
  sound.setMusic(musicOn);
}
updateMusic();
document.addEventListener('click', sound.unlock, true);
music.onclick = () => {
  musicOn = !musicOn;
  updateMusic();
  save('music', musicOn);
};

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i],arr[j]] = [arr[j],arr[i]];
  }
  return arr;
}
function progress(n) {
  $('#score').textContent = n;
  $('.meter').setAttribute('aria-valuenow', n);
  [...stars.children].forEach((el,i) => {
    el.classList.toggle('earned', i < n);
    el.classList.toggle('pop', i === n - 1);
  });
}
function startRound(repeat = false, first = false) {
  clearTimeout(feedbackTimer);
  const intro = first && !learned.size && topic === all;
  $('#choose span').textContent = topic === all ? '分类学习' : topic;
  $('#choose').setAttribute('aria-label', '分类学习，当前' + topic);
  if (!repeat) {
    const pool = shuffle(poolFor(topic)).filter(id => !questions?.includes(id));
    questions = pool.sort((a,b) => Number(learned.has(a)) - Number(learned.has(b))).slice(0,total);
    if (intro) questions = ['cat', ...questions.filter(id => id !== 'cat')].slice(0,total);
  }
  index = 0;
  stars.innerHTML = star.repeat(total);
  progress(0);
  show(intro, !first);
}
function promptFor(id) {
  return ({数字:'数星星', 颜色:'认颜色'})[topicOf[id]] || '看图选字';
}
function show(intro = false, read = true) {
  const id = questions[index];
  wrong = 0;
  locked = false;
  title.textContent = promptFor(id);
  $('.scene').classList.toggle('counting', topicOf[id] === '数字');
  $('#subject').src = 'assets/words/' + id + '.webp';
  // 同一张图里有时包含多个事物，例如雨云、火车和车轮。
  const related = {rain:['cloud','water'], train:['car','wheel'], car:['wheel'], station:['car'], book:['paper'], notebook:['paper','book']};
  const others = shuffle(poolFor(topicOf[id]).filter(key =>
    key !== id && !related[id]?.includes(key) && !examples[id].includes(words[key])
  )).slice(0,2);
  const options = intro ? ['hill','cat','flower'] : shuffle([id,...others]);
  answers.replaceChildren();
  answers.classList.remove('solved');
  for (const key of options) {
    const button = document.createElement('button');
    button.className = 'card';
    button.innerHTML = '<span>' + words[key] + '</span>';
    button.dataset.word = key;
    button.onclick = () => select(button);
    answers.append(button);
  }
  $('#hint').disabled = false;
  $('#book').disabled = false;
  $('#choose').disabled = false;
  if (read) listen();
}
function animate(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}
function listen() {
  // 答对后再点朗读，给完整的示例词留出时间。
  if (locked) {
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(advance, 2550);
  }
  animate(picture,'talk');
  sound.speak(questions[index]);
}
$('#listen').onclick = picture.onclick = listen;

function hint() {
  if (locked) return;
  clearTimeout(feedbackTimer);
  title.textContent = '找一找';
  answers.querySelector('[data-word="' + questions[index] + '"]').classList.add('clue');
  listen();
}
$('#hint').onclick = hint;
function select(button) {
  if (locked) return;
  const id = questions[index];
  clearTimeout(feedbackTimer);
  if (button.dataset.word !== id) {
    animate(button, 'wiggle');
    if (++wrong >= 2) return hint();
    title.textContent = '再试一试';
    sound.speak(index % 2 ? 'again' : 'retry');
    feedbackTimer = setTimeout(() => { title.textContent = promptFor(id) }, 1900);
    return;
  }
  locked = true;
  $('#hint').disabled = true;
  $('#book').disabled = true;
  $('#choose').disabled = true;
  learned.add(id);
  save('learned', [...learned]);
  title.textContent = examples[id];
  answers.classList.add('solved');
  button.classList.remove('clue','wiggle');
  button.classList.add('right');
  progress(index + 1);
  celebrate();
  animate(picture,'talk');
  sound.speak(['great','bravo','yes'][index % 3]);
  sound.chime();
  advanceTimer = setTimeout(advance, 1750);
}

function advance() {
  index++;
  if (index < total) show();
  else {
    fillWords($('#review'), questions);
    finish.showModal();
    sound.chime(true);
    sound.speak('win');
  }
}

function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#ff8167','#62c2ff','#ffc62c','#78dbab','#ff9aba'];
  const layer = $('#confetti');
  for (let i = 0; i < 32; i++) {
    const bit = document.createElement('i');
    const side = i % 2 ? 1 : -1;
    bit.style.left = 50 + side * (12 + Math.random() * 32) + '%';
    bit.style.top = 6 + Math.random() * 32 + '%';
    bit.style.setProperty('--x', side * (Math.random() * 20 - 6) + 'vw');
    bit.style.animationDelay = Math.random() * .27 + 's';
    bit.style.background = colors[i % colors.length];
    layer.append(bit);
  }
  setTimeout(() => layer.replaceChildren(), 1720);
}

function fillWords(container, keys) {
  container.replaceChildren();
  for (const id of keys) {
    const b = document.createElement('button');
    b.className = 'word';
    b.innerHTML = '<img alt="" src="assets/words/' + id + '.webp">' + words[id] +
      '<small>' + examples[id] + '</small>';
    if (learned.has(id) && container.id === 'library') {
      b.insertAdjacentHTML('beforeend', star);
      b.querySelector('svg').classList.add('earned');
    }
    b.onclick = () => {
      activeWord?.classList.remove('playing');
      activeWord = b;
      b.classList.add('playing');
      sound.speak(id);
    };
    container.append(b);
  }
}
function selectTopic(name) {
  sound.stop();
  picker.close();
  album.close();
  finish.close();
  if (topic !== name || !locked) questions = null;
  topic = name;
  save('topic', topic);
  startRound();
}
const covers = ['cat','fruit','umbrella','flower','noodles','hat','book','car','blue','num3'];
function openTopics() {
  sound.stop();
  $('#topicSummary').textContent = '已答对 ' + learned.size + ' / ' + ids.length + ' 个字，选一组来玩吧！';
  $('#topicGrid').replaceChildren();
  catalog.forEach(({name}, i) => {
    const keys = poolFor(name);
    const btn = document.createElement('button');
    btn.className = 'topic';
    btn.setAttribute('aria-pressed', String(name === topic));
    btn.innerHTML = '<img alt="" src="assets/words/' + covers[i] + '.webp">' +
      name + '<small>' + star + keys.filter(id => learned.has(id)).length + ' / ' + keys.length + '</small>';
    btn.onclick = () => selectTopic(name);
    $('#topicGrid').append(btn);
  });
  picker.showModal();
}
$('#choose').onclick = $('#switchTopic').onclick = openTopics;
$('#closeTopics').onclick = () => picker.close();
$('#mix').onclick = () => selectTopic(all);
for (const name of [all,...topics.keys()]) filter.add(new Option(name,name));
function refreshLibrary() {
  sound.stop();
  const keys = poolFor(filter.value);
  $('#summary').textContent = '已答对 ' + keys.filter(id => learned.has(id)).length + ' / ' + keys.length + ' 个字，点图听一听';
  fillWords($('#library'),keys);
  $('#library').scrollTop = 0;
}
filter.onchange = refreshLibrary;
$('#practice').onclick = () => selectTopic(filter.value);
$('#book').onclick = () => {
  if (locked) return;
  filter.value = topic;
  refreshLibrary();
  album.showModal();
};
$('.close').onclick = () => { sound.stop(); album.close() };
album.oncancel = sound.stop;
for (const panel of [album,picker]) {
  panel.onclick = e => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      sound.stop();
      panel.close();
    }
  };
}
$('.trophy').innerHTML = star.repeat(total);
$('.trophy').querySelectorAll('svg').forEach(el => el.classList.add('earned'));
function playAgain(repeat) {
  finish.close();
  startRound(repeat);
}
$('#repeat').onclick = () => playAgain(true);
$('#next').onclick = () => playAgain(false);
finish.oncancel = e => { e.preventDefault(); playAgain(false) };
document.addEventListener('keydown', e => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || album.open || finish.open || picker.open) return;
  if (['1','2','3'].includes(e.key)) {
    sound.unlock();
    answers.children[Number(e.key)-1].click();
  }
});
startRound(false,true);
if ('serviceWorker' in navigator && window.isSecureContext && window.top === window.self) {
  navigator.serviceWorker.register('./sw.js').catch(err => console.warn('离线缓存暂不可用', err));
}

