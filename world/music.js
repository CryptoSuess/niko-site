// A quiet night-time loop, made in the browser so there is nothing to download.
const CHORDS = [[110, 164.8, 220, 261.6], [87.3, 130.8, 174.6, 220], [98, 146.8, 196, 246.9], [82.4, 123.5, 164.8, 196]];

export function createMusic() {
  let timer = null, step = 0, out = null;
  function chord(audio) {
    const t = audio.currentTime, notes = CHORDS[step++ % CHORDS.length];
    for (const hz of notes) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.028, t + 2.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 8.4);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 8.5);
    }
  }
  return {
    set(audio, on) {
      if (!audio) return;
      clearInterval(timer); timer = null;
      out ??= audio.createGain();
      out.connect(audio.destination);
      out.gain.value = on ? 1 : 0;
      if (on) { chord(audio); timer = setInterval(() => chord(audio), 7000); }
    },
  };
}
