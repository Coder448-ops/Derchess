"use client";

/**
 * Synthesized board sounds (WebAudio — no audio assets required).
 * Subtle, professional tones for move / capture / check / castle / game events.
 */

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean): void {
  enabled = v;
}

function getCtx(): AudioContext | null {
  if (!enabled) return null;
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; gain?: number; delay?: number; slideTo?: number } = {}
): void {
  const c = getCtx();
  if (!c) return;
  const { type = "triangle", gain = 0.16, delay = 0, slideTo } = opts;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, gain = 0.1, delay = 0): void {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.floor(c.sampleRate * dur);
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const g = c.createGain();
  g.gain.value = gain;
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1600;
  src.connect(filter).connect(g).connect(c.destination);
  src.start(t0);
}

export type SoundName =
  | "move"
  | "capture"
  | "check"
  | "castle"
  | "promote"
  | "start"
  | "win"
  | "lose"
  | "draw"
  | "illegal"
  | "tick";

export function playSound(name: SoundName): void {
  switch (name) {
    case "move":
      tone(392, 0.07, { type: "triangle", gain: 0.13 });
      break;
    case "capture":
      noise(0.09, 0.09);
      tone(233, 0.09, { type: "square", gain: 0.07 });
      break;
    case "check":
      tone(523, 0.07, { gain: 0.12 });
      tone(659, 0.09, { delay: 0.07, gain: 0.12 });
      break;
    case "castle":
      tone(330, 0.06, { gain: 0.11 });
      tone(440, 0.07, { delay: 0.1, gain: 0.11 });
      break;
    case "promote":
      tone(440, 0.07, { gain: 0.12 });
      tone(554, 0.07, { delay: 0.08, gain: 0.12 });
      tone(659, 0.12, { delay: 0.16, gain: 0.13 });
      break;
    case "start":
      tone(392, 0.08, { gain: 0.1 });
      tone(523, 0.12, { delay: 0.1, gain: 0.11 });
      break;
    case "win":
      tone(523, 0.1, { gain: 0.13 });
      tone(659, 0.1, { delay: 0.11, gain: 0.13 });
      tone(784, 0.2, { delay: 0.22, gain: 0.14 });
      break;
    case "lose":
      tone(392, 0.12, { gain: 0.12 });
      tone(311, 0.16, { delay: 0.13, gain: 0.12 });
      tone(233, 0.24, { delay: 0.28, gain: 0.12 });
      break;
    case "draw":
      tone(392, 0.1, { gain: 0.1 });
      tone(392, 0.1, { delay: 0.14, gain: 0.08 });
      break;
    case "illegal":
      tone(140, 0.14, { type: "sawtooth", gain: 0.09 });
      break;
    case "tick":
      tone(880, 0.03, { type: "square", gain: 0.05 });
      break;
  }
}
