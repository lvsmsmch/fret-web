import { midi } from "./chords";
export function pluck(note: number, rate: number) {
  const period = Math.round(rate / (440 * 2 ** ((note - 69) / 12)) + 0.5);
  const samples = new Float32Array(Math.round(rate * 2.4));
  const ring = Float32Array.from(
    { length: period },
    () => Math.random() * 2 - 1,
  );
  const dc = ring.reduce((a, b) => a + b) / period;
  for (let i = 0; i < period; i++) ring[i] -= dc;
  for (let i = 0; i < samples.length; i++) {
    const j = i % period;
    samples[i] =
      ring[j] *
      0.145 *
      Math.min(1, i / 50, (samples.length - i) / 3000) *
      Math.exp((-1.35 * i) / rate);
    ring[j] = 0.498 * (ring[j] + ring[(j + 1) % period]);
  }
  return samples;
}
let context: AudioContext | undefined;
let voices: AudioBufferSourceNode[] = [];
let generation = 0;
export function stop() {
  generation++;
  for (const voice of voices) voice.stop();
  voices = [];
}
export async function play(shape: number[], capo = 0) {
  stop();
  const current = generation;
  const ctx = (context ??= new AudioContext());
  await ctx.resume();
  if (generation !== current) return;
  const start = ctx.currentTime + 0.02;
  voices = midi(shape, capo).map((note, i) => {
    const data = pluck(note, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(start + 0.024 * i);
    return source;
  });
}
