// Original WebAudio sound, no assets: a radial engine whose note follows the throttle,
// gun chatter, a missile whoosh, explosions and UI clicks, all synthesised from oscillators
// and filtered noise. M toggles mute; the context only starts after a user gesture.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOscillator = null;
  let engineGain = null;
  let muted = false;
  let lastGunAt = 0;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);
    engineOscillator = context.createOscillator();
    engineOscillator.type = 'sawtooth';
    engineOscillator.frequency.value = 62;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOscillator.connect(engineFilter).connect(engineGain).connect(master);
    engineOscillator.start();
    return true;
  }

  function noiseBurst(durationSec, filterFreq, gainValue, sweepTo) {
    if (!ensureContext()) return;
    const sampleCount = Math.floor(context.sampleRate * durationSec);
    const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, context.currentTime);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, context.currentTime + durationSec);
    const gain = context.createGain();
    gain.gain.setValueAtTime(gainValue, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + durationSec);
    source.connect(filter).connect(gain).connect(master);
    source.start();
  }

  function tone(freqFrom, freqTo, durationSec, gainValue, type = 'sine') {
    if (!ensureContext()) return;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freqFrom, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), context.currentTime + durationSec);
    const gain = context.createGain();
    gain.gain.setValueAtTime(gainValue, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + durationSec);
    oscillator.connect(gain).connect(master);
    oscillator.start();
    oscillator.stop(context.currentTime + durationSec + 0.02);
  }

  return {
    unlock() { ensureContext(); },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() { return muted; },
    /** The radial engine: pitch and volume follow throttle, silent on the ground screens. */
    engine(throttle, flying) {
      if (!context || !engineOscillator) return;
      const target = flying ? 0.05 + throttle * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.12);
      engineOscillator.frequency.setTargetAtTime(52 + throttle * 78, context.currentTime, 0.12);
    },
    guns() {
      const now = performance.now();
      if (now - lastGunAt < 85) return;
      lastGunAt = now;
      noiseBurst(0.07, 1900, 0.16, 700);
    },
    missileLaunch() { noiseBurst(0.65, 480, 0.3, 2600); },
    explosion() { noiseBurst(0.8, 220, 0.5, 55); tone(120, 38, 0.7, 0.32, 'triangle'); },
    lockTone() { tone(1180, 1180, 0.11, 0.08, 'square'); },
    warningTone() { tone(740, 740, 0.14, 0.09, 'square'); },
    ringChime() { tone(880, 1320, 0.22, 0.12, 'sine'); },
    click() { tone(660, 520, 0.06, 0.07, 'triangle'); },
    landingThump() { noiseBurst(0.25, 160, 0.3, 70); },
  };
}
