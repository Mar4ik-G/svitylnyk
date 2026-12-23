// Захоплення звуку без помічника (Windows): один канал входу → 16 кГц s16le порціями по 0,1 с.
// AudioContext уже має частоту 16 кГц, перерахунок робить Chromium. channel: 0 — середнє всіх каналів, 1… — конкретний.
class Tap extends AudioWorkletProcessor {
  constructor(o) { super(); this.ch = o.processorOptions.channel; this.buf = new Int16Array(1600); this.n = 0; }
  process(inputs) {
    const c = inputs[0]; if (!c || !c.length) return true;
    const one = this.ch > 0 ? c[Math.min(this.ch, c.length) - 1] : null;
    for (let i = 0; i < c[0].length; i++) {
      let v = 0; if (one) v = one[i]; else { for (const x of c) v += x[i]; v /= c.length; }
      this.buf[this.n++] = Math.max(-32768, Math.min(32767, Math.round(v * 32768)));
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.buffer, [this.buf.buffer]); this.buf = new Int16Array(1600); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('tap', Tap);
