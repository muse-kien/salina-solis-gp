// Procedural WebAudio sound for Salina Solis GP — no audio files at all.
// A solar-turbine engine (detuned saws through a speed-tracking low-pass,
// plus a high turbine whine), drift screech and salt rumble from filtered
// noise, boost whooshes, collision thuds, countdown beeps and small victory
// arpeggios. The context is created lazily on the first user gesture and the
// whole system stays silent when muted or unavailable.

/** Create the sound system; call `unlock()` from a click or keypress. */
export function createSoundSystem() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let whineOsc = null;
  let noiseGain = null;
  let muted = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    try {
      const AudioCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AudioCtor) return;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 240;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'triangle';
      whineOsc = ctx.createOscillator();
      whineOsc.type = 'sine';
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      whineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
      whineOsc.start();
      // Looping filtered noise bed for drift / off-track sounds.
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let v = 0;
      for (let i = 0; i < data.length; i += 1) {
        v = v * 0.6 + (i % 7 < 3 ? 0.4 : -0.25);
        data[i] = v;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 1250;
      noiseFilter.Q.value = 2.5;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  function tone(freqFrom, freqTo, seconds, type = 'sine', volume = 0.2, delay = 0) {
    if (!ctx || !master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.03);
      return muted;
    },
    /** Continuous engine + tyre noise, driven every frame from car state. */
    updateEngine(rpm, slipAmount, offTrack, racing) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const base = 55 + (rpm / 9000) * 165;
      engineOsc.frequency.setTargetAtTime(base, t, 0.05);
      engineOsc2.frequency.setTargetAtTime(base * 1.5 + 4, t, 0.05);
      whineOsc.frequency.setTargetAtTime(base * 6, t, 0.05);
      engineFilter.frequency.setTargetAtTime(180 + (rpm / 9000) * 1300, t, 0.08);
      const noiseLevel = !racing ? 0 : offTrack ? 0.1 : Math.min(0.14, slipAmount * 0.0035);
      noiseGain.gain.setTargetAtTime(noiseLevel, t, 0.06);
      // The engine drone itself must fall silent outside a live race:
      // the gain used to sit at 0.06 forever, so the last race's RPM kept
      // droning over the results screen and the menu.
      if (engineGain) engineGain.gain.setTargetAtTime(racing ? 0.06 : 0, t, 0.08);
    },
    beep(final) { tone(final ? 880 : 440, final ? 880 : 440, final ? 0.42 : 0.13, 'square', 0.12); if (final) tone(1320, 1320, 0.42, 'square', 0.07); },
    boost() { tone(220, 880, 0.34, 'triangle', 0.22); },
    wall(strength) { tone(145, 38, 0.12, 'sine', Math.min(0.4, 0.1 + strength / 300)); },
    lapChime() { tone(523, 523, 0.09, 'sine', 0.16); tone(784, 784, 0.14, 'sine', 0.16, 0.09); },
    finalLap() { tone(880, 880, 0.09, 'square', 0.12); tone(880, 880, 0.09, 'square', 0.12, 0.14); tone(880, 880, 0.16, 'square', 0.12, 0.28); },
    victory() {
      tone(523, 523, 0.16, 'triangle', 0.2);
      tone(659, 659, 0.16, 'triangle', 0.2, 0.13);
      tone(784, 784, 0.16, 'triangle', 0.2, 0.26);
      tone(1175, 1175, 0.34, 'triangle', 0.2, 0.39);
    },
    click() { tone(660, 520, 0.03, 'square', 0.06); },
    upgrade() { tone(392, 392, 0.08, 'triangle', 0.14); tone(587, 587, 0.14, 'triangle', 0.14, 0.08); },
  };
}
