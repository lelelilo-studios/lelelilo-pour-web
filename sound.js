class Pour extends AudioWorkletProcessor {
constructor(options) {
super();
const module = new WebAssembly.Module(options.processorOptions.bytes);
this.wasm = new WebAssembly.Instance(module, {}).exports;
this.wasm.begin(sampleRate);
this.port.onmessage = ({ data }) => {
const w = this.wasm;
if (data instanceof Float32Array) {
for (let i = 0; i + 5 <= data.length; i += 5) {
new Float32Array(w.memory.buffer, w.cue_at(), 5).set(data.subarray(i, i + 5));
w.cue();
}
} else if (data && data.samples) {
const at = w.sound_at(data.samples.length);
new Float32Array(w.memory.buffer, at, data.samples.length).set(data.samples);
w.voice(data.id, data.rate);
}
};
}
process(_, [out]) {
const n = out[0].length, at = this.wasm.render(n), all = new Float32Array(this.wasm.memory.buffer, at, 4096);
out[0].set(all.subarray(0, n));
if (out[1]) out[1].set(all.subarray(2048, 2048 + n));
return true;
}
}
registerProcessor('pour', Pour);
