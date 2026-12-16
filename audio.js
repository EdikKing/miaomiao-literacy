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
  // iPadOS 的桌面模式会报告 MacIntel。旧版 Safari 没有 Audio Session API。
  const appleTouch = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let playbackSession = false;

  function resumeAudio() {
    if (document.hidden) return;
    // 在首次点按时先选媒体播放通道，再创建或恢复 Web Audio。
    try {
      const session = navigator.audioSession;
      if (session && session.type !== 'playback') session.type = 'playback';
      playbackSession = session?.type === 'playback';
    } catch {
      playbackSession = false;
    }
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => console.warn('音频暂停，下一次点按时重试'));
    }
  }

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
    resumeAudio();
    const Engine = window.AudioContext || window.webkitAudioContext;
    if (!Engine) return;
    if (!ctx || ctx.state === 'closed') {
      try {
        ctx = new Engine();
      } catch {
        ctx = null;
        return;
      }
      music = ctx.createGain();
      music.gain.value = 0;
      music.connect(ctx.destination);
      setMusic(enabled);
      resumeAudio();
    }
  }

  function stop() {
    ++serial;
    if (voice) {
      voice.onended = null;
      voice.stop();
      voice = null;
    }
    player.onended = player.onerror = null;
    player.pause();
    reading = false;
    level();
  }
  async function speak(id) {
    if (document.hidden) return;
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
    function playMedia() {
      // 在用户手势内直接播放，避免等待被 Safari 挂起的音频上下文。
      player.src = url;
      player.onended = end;
      player.onerror = end;
      player.play().catch(end);
    }
    if (!ctx || ctx.state !== 'running' || (appleTouch && !playbackSession)) {
      return playMedia();
    }
    try {
      if (!clips.has(id)) {
        clips.set(id, fetch(url).then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes)));
      }
      const clip = await clips.get(id);
      if (ticket !== serial) return;
      if (ctx.state !== 'running') return playMedia();
      voice = ctx.createBufferSource();
      voice.buffer = clip;
      voice.connect(ctx.destination);
      voice.onended = end;
      voice.start();
    } catch {
      if (ticket !== serial) return;
      clips.delete(id);
      playMedia();
    }
  }
  function chime(final = false) {
    if (ctx?.state !== 'running') return;
    const notes = final ? [72,76,79,84] : [79,84];
    notes.forEach((key, i) => note(ctx.destination, key, ctx.currentTime + i * .105, .44, .064));
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
      ctx?.suspend().catch(() => {});
    } else if (ctx) resumeAudio();
  });
  window.addEventListener('pageshow', () => { if (ctx) resumeAudio() });
  return { setMusic, unlock, speak, chime, stop };
})();

