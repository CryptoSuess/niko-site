// The Howl demo: rings plus a synthesized wolf howl. Sound plays only when someone presses the button.
(function initHowl() {
  const siren = document.getElementById('siren');
  const play = document.getElementById('howlPlay');
  if (!siren || !play) return;

  const LENGTH = 3.2;
  let audio;

  function ring() {
    siren.classList.remove('is-howling');
    void siren.offsetWidth;
    siren.classList.add('is-howling');
  }

  function howl() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio = audio || new Audio();
    audio.resume();
    const t = audio.currentTime + 0.03;

    const out = audio.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.16, t + 0.45);
    out.gain.setValueAtTime(0.16, t + 1.9);
    out.gain.exponentialRampToValueAtTime(0.0001, t + LENGTH);

    const soften = audio.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 1500;
    soften.connect(out).connect(audio.destination);

    const wobble = audio.createOscillator();
    const depth = audio.createGain();
    wobble.frequency.value = 5.2;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(9, t + 1.4);
    wobble.connect(depth);
    wobble.start(t);
    wobble.stop(t + LENGTH);

    [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]].forEach(([multiple, type, level]) => {
      const voice = audio.createOscillator();
      const mix = audio.createGain();
      voice.type = type;
      mix.gain.value = level;
      voice.frequency.setValueAtTime(260 * multiple, t);
      voice.frequency.exponentialRampToValueAtTime(560 * multiple, t + 0.7);
      voice.frequency.setValueAtTime(560 * multiple, t + 1.7);
      voice.frequency.exponentialRampToValueAtTime(300 * multiple, t + LENGTH);
      depth.connect(voice.frequency);
      voice.connect(mix).connect(soften);
      voice.start(t);
      voice.stop(t + LENGTH);
    });
  }

  play.addEventListener('click', () => {
    play.disabled = true;
    setTimeout(() => { play.disabled = false; }, LENGTH * 1000);
    ring();
    howl();
  });

  ring();
})();
