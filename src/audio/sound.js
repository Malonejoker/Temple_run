// Musique et effets sonores, synthétisés dans le navigateur (Web Audio) : aucun fichier à charger,
// aucune question de droits. La musique est une boucle synthwave (basse, nappe, arpège, batterie).
//
// Les navigateurs bloquent le son tant que le joueur n'a pas cliqué ou appuyé sur une touche :
// unlock() est appelé au premier geste.

const BPM = 104;
const STEP = 60 / BPM / 4; // durée d'une double croche, en secondes
const LOOKAHEAD = 0.25; // on programme les notes 0,25 s à l'avance
const MUSIC_VOLUME = 0.32;
const SFX_VOLUME = 0.5;

const midi = (note) => 440 * 2 ** ((note - 69) / 12);

// Grille d'accords (une mesure chacun) : la mineur, fa, do, sol. Notes MIDI.
const CHORDS = [
  { bass: 45, notes: [57, 60, 64, 69] }, // Am
  { bass: 41, notes: [53, 57, 60, 65] }, // F
  { bass: 48, notes: [55, 60, 64, 67] }, // C
  { bass: 43, notes: [55, 59, 62, 67] }, // G
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2]; // ordre des notes de l'arpège sur une mesure

export function createSound() {
  let ctx = null;
  let master, musicBus, sfxBus, delay, noise;
  let musicOn = true;
  let sfxOn = true;
  let step = 0; // double croche en cours de la boucle (64 par tour)
  let nextTime = 0;
  let timer = null;

  function setup() {
    ctx = new AudioContext();
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = musicOn ? MUSIC_VOLUME : 0;
    musicBus.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_VOLUME;
    sfxBus.connect(master);

    // Écho sur l'arpège.
    delay = ctx.createDelay(1);
    delay.delayTime.value = STEP * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(musicBus);

    // Une seconde de bruit blanc, pour la batterie et les effets.
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Note simple : oscillateur → filtre passe-bas → enveloppe. */
  function tone(bus, { type = 'sawtooth', freq, start, duration, volume, attack = 0.005, cutoff = 4000, detune = 0, slideTo }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    osc.detune.value = detune;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(filter).connect(gain).connect(bus);
    osc.start(start);
    osc.stop(start + duration + 0.05);
    return gain;
  }

  function burst(bus, { start, duration, volume, type = 'highpass', freq = 7000, q = 0.7 }) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter).connect(gain).connect(bus);
    src.start(start, Math.random() * 0.5);
    src.stop(start + duration + 0.05);
  }

  function kick(start) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, start);
    osc.frequency.exponentialRampToValueAtTime(42, start + 0.16);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.9, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
    osc.connect(gain).connect(musicBus);
    osc.start(start);
    osc.stop(start + 0.35);
  }

  /** Programme une double croche de la boucle. */
  function playStep(s, time) {
    const bar = Math.floor(s / 16) % CHORDS.length;
    const beat = s % 16;
    const chord = CHORDS[bar];

    if (beat % 4 === 0) kick(time);
    if (beat === 4 || beat === 12) burst(musicBus, { start: time, duration: 0.18, volume: 0.35, type: 'bandpass', freq: 1800, q: 0.8 });
    if (beat % 2 === 0) burst(musicBus, { start: time, duration: beat % 4 === 2 ? 0.09 : 0.04, volume: 0.12 });

    // Basse en croches, octave sautée sur les contretemps.
    if (beat % 2 === 0) {
      const note = chord.bass + (beat % 4 === 2 ? 12 : 0);
      tone(musicBus, { freq: midi(note), start: time, duration: STEP * 1.8, volume: 0.28, cutoff: 700 });
    }

    // Arpège en doubles croches, avec écho.
    const arp = tone(musicBus, {
      type: 'square',
      freq: midi(chord.notes[ARP[beat]] + 12),
      start: time,
      duration: STEP * 0.9,
      volume: 0.05,
      cutoff: 2600,
    });
    arp.connect(delay);

    // Nappe : l'accord entier, tenu toute la mesure, voix légèrement désaccordées.
    if (beat === 0) {
      for (const note of chord.notes.slice(0, 3)) {
        for (const detune of [-8, 8]) {
          tone(musicBus, { freq: midi(note), start: time, duration: STEP * 16, volume: 0.035, attack: 0.6, cutoff: 1400, detune });
        }
      }
    }
  }

  function schedule() {
    while (nextTime < ctx.currentTime + LOOKAHEAD) {
      playStep(step, nextTime);
      step = (step + 1) % (16 * CHORDS.length);
      nextTime += STEP;
    }
  }

  function startMusic() {
    if (!ctx || timer) return;
    nextTime = ctx.currentTime + 0.05;
    step = 0;
    timer = setInterval(schedule, 60);
    schedule();
  }

  function stopMusic() {
    clearInterval(timer);
    timer = null;
  }

  /** À appeler sur un geste du joueur (clic, touche) : crée ou réveille le son. */
  function unlock() {
    if (!ctx) setup();
    if (ctx.state === 'suspended') ctx.resume();
    if (musicOn) startMusic();
  }

  function setMusic(on) {
    musicOn = on;
    if (!ctx) return;
    const now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(on ? MUSIC_VOLUME : 0, now, 0.15);
    if (on) startMusic();
    else setTimeout(() => !musicOn && stopMusic(), 600); // après le fondu
  }

  function setSfx(on) {
    sfxOn = on;
  }

  /** Effet sonore : 'click', 'lane', 'question', 'right', 'wrong', 'buy', 'denied', 'over'. */
  function play(name) {
    if (!ctx || !sfxOn || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    const note = (n, at, duration = 0.18, volume = 0.3, type = 'triangle') =>
      tone(sfxBus, { type, freq: midi(n), start: t + at, duration, volume, cutoff: 6000 });
    switch (name) {
      case 'click':
        note(84, 0, 0.06, 0.18, 'square');
        break;
      case 'lane':
        burst(sfxBus, { start: t, duration: 0.12, volume: 0.18, type: 'bandpass', freq: 2400, q: 1.2 });
        break;
      case 'question':
        note(79, 0, 0.25, 0.16);
        note(86, 0.07, 0.3, 0.12);
        break;
      case 'right':
        note(76, 0, 0.12);
        note(83, 0.08, 0.14);
        note(88, 0.16, 0.3);
        break;
      case 'wrong':
        tone(sfxBus, { freq: 220, slideTo: 90, start: t, duration: 0.4, volume: 0.3, cutoff: 1200 });
        tone(sfxBus, { freq: 233, slideTo: 95, start: t, duration: 0.4, volume: 0.2, cutoff: 1200 });
        break;
      case 'buy':
        [72, 76, 79, 84, 88].forEach((n, i) => note(n, i * 0.06, 0.25, 0.22, 'square'));
        break;
      case 'denied':
        note(52, 0, 0.12, 0.25, 'square');
        note(48, 0.12, 0.2, 0.25, 'square');
        break;
      case 'over':
        [67, 63, 60, 55].forEach((n, i) => note(n, i * 0.16, 0.35, 0.25, 'sawtooth'));
        break;
    }
  }

  return { unlock, setMusic, setSfx, play };
}
