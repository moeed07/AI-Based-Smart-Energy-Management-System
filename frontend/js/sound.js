// sound.js — optional, synthesised (no audio files). OFF by default.
let ctx = null;
let enabled = false;

function tone({ f = 440, f2 = f, dur = 0.15, type = "sine", vol = 0.05, noise = false }) {
  if (!enabled) return;
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  gain.connect(ctx.destination);
  if (noise) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = 0.8;
    src.connect(bp).connect(gain); src.start(t);
  } else {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    o.connect(gain); o.start(t); o.stop(t + dur);
  }
}

export const sound = {
  get enabled() { return enabled; },
  toggle() { enabled = !enabled; if (enabled) this.click(); return enabled; },
  click: () => tone({ f: 1400, f2: 900, dur: 0.06, type: "square", vol: 0.02 }),
  zap: () => { tone({ f: 3000, dur: 0.25, noise: true, vol: 0.05 }); tone({ f: 120, f2: 60, dur: 0.3, type: "sawtooth", vol: 0.03 }); },
  activate: () => { tone({ f: 180, f2: 720, dur: 0.5, type: "sawtooth", vol: 0.025 }); tone({ f: 2400, dur: 0.18, noise: true, vol: 0.03 }); },
  ai: () => { tone({ f: 520, f2: 1040, dur: 0.25, type: "triangle", vol: 0.04 }); setTimeout(() => tone({ f: 780, f2: 1560, dur: 0.3, type: "triangle", vol: 0.035 }), 160); },
  alert: () => { [0, 220, 440].forEach((d) => setTimeout(() => tone({ f: 880, f2: 660, dur: 0.18, type: "square", vol: 0.03 }), d)); },
};
