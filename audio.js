// 原创 16 小节摇摆节奏。按八分音符编号，0 表示休止。
const sound = (() => {
  const tune = [
    [76,0,79,0,81,79,76,0], [74,0,71,74,0,0,0,0],
    [72,0,76,0,79,76,72,0], [69,0,72,0,0,0,0,0],
    [69,72,76,0,77,0,76,0], [74,0,72,0,0,67,69,0],
    [71,0,74,0,79,0,81,79], [76,0,0,0,0,0,0,0],
    [79,0,79,81,84,0,79,0], [83,0,79,0,0,0,0,0],
    [81,0,76,0,72,76,81,0], [79,0,0,0,0,0,76,0],
    [77,0,81,0,77,0,72,0], [76,0,79,0,0,0,72,0],
    [74,0,79,0,74,71,69,71], [72,0,0,0,0,0,0,0]
  ];
  const chords = {
    C: [48,60,64,67], G: [43,59,62,67], Am: [45,57,60,64],
    F: [41,57,60,65], Dm: [38,57,62,65], Em: [40,59,64,67]
  };
  const changes = 'C G Am F F C G C C G Am Em F C G C'.split(' ');
  const step = 30 / 106;
  const clips = new Map();
  let ctx, music, voice, timer, slot = 0, time, enabled = true, reading = false, serial = 0;
  const player = new Audio();

  function note(output, midi, start, length, volume, type = 'sine', ratio = 1) {
    const osc = ctx.createOscillator(), envelope = ctx.createGain();
    osc.type = type;
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12) * ratio;
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
    osc.connect(envelope).connect(output);
    osc.start(start);
    osc.stop(start + length + .02);
  }

  function schedule() {
    if (ctx.state !== 'running') return;
    if (time < ctx.currentTime) time = ctx.currentTime + .04;
    while (time < ctx.currentTime + .18) {
      const bar = Math.floor(slot / 8), beat = slot % 8;
      const chord = chords[changes[bar]], key = tune[bar][beat];
      const at = time + (beat % 2 ? .045 : 0);
      if (key) {
        // 木琴的基音、泛音与极短的敲击声
        note(music, key, at, .89, .16);
        note(music, key, at, .34, .048, 'sine', 2);
        note(music, key, at, .11, .025, 'sine', 4.015);
      }
      if (beat % 4 === 0) {
        note(music, chord[0] + (beat ? 7 : 0), at, .74, .15, 'triangle');
        note(music, 34, at, .23, .08);
      }
      if (beat === 2 || beat === 6 || (beat === 7 && bar % 4 === 2)) {
        chord.slice(1).forEach((pitch, i) => note(music, pitch, at + i * .014, .45, .056, 'triangle'));
        note(music, 94, at, .055, .022);
      }
      time += step;
      slot = (slot + 1) % (tune.length * 8);
    }
  }

  function level() {
    if (music) music.gain.setTargetAtTime(enabled ? (reading ? .055 : .3) : 0, ctx.currentTime, .055);
  }
  function setMusic(on) {
    enabled = on;
    level();
    clearInterval(timer);
    if (ctx && on) {
      time = ctx.currentTime + .06;
      schedule();
      timer = setInterval(schedule, 75);
    }
  }
  function unlock() {
    const Engine = window.AudioContext || window.webkitAudioContext;
    if (!Engine) return;
    if (!ctx) {
      ctx = new Engine();
      music = ctx.createGain();
      music.gain.value = 0;
      music.connect(ctx.destination);
      setMusic(enabled);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function stop() {
    ++serial;
    if (voice) {
      voice.onended = null;
      voice.stop();
      voice = null;
    }
    player.pause();
    reading = false;
    level();
  }
  async function speak(id) {
    stop();
    const ticket = serial;
    const url = 'assets/voice/' + id + '.mp3';
    reading = true;
    level();
    const end = () => {
      if (ticket !== serial) return;
      voice = null;
      reading = false;
      level();
    };
    try {
      if (!ctx) throw new Error('HTMLAudio');
      if (!clips.has(id)) {
        clips.set(id, fetch(url).then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes)));
      }
      const clip = await clips.get(id);
      if (ticket !== serial) return;
      voice = ctx.createBufferSource();
      voice.buffer = clip;
      voice.connect(ctx.destination);
      voice.onended = end;
      voice.start();
    } catch {
      if (ticket !== serial) return;
      clips.delete(id);
      player.src = url;
      player.onended = player.onerror = end;
      player.play().catch(end);
    }
  }
  function chime(final = false) {
    if (!ctx) return;
    const notes = final ? [72,76,79,84] : [79,84];
    notes.forEach((key, i) => note(ctx.destination, key, ctx.currentTime + i * .105, .44, .064));
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
      ctx?.suspend().catch(() => {});
    } else {
      ctx?.resume().catch(() => {});
    }
  });
  return { setMusic, unlock, speak, chime, stop };
})();

