const BUILD = window.__lelelilo_build;
const KEY = 'lelelilo-pour';
const VOICES = ['yawn_1', 'yawn_2', 'yawn_3', 'sip_1', 'sip_2', 'sip_3', 'sigh_1', 'sigh_2', 'sigh_3', 'hum_1', 'hum_2', 'ooh_1', 'ooh_2', 'yay_1',
'yay_2', 'giggle_1', 'giggle_2', 'nuhuh_1', 'nuhuh_2', 'ohno_1', 'ohno_2', 'hello_1', 'bye_1'];
let context = null, node = null, waiting = [];
let kept = null;
async function sound() {
const Context = window.AudioContext || window.webkitAudioContext;
if (!Context || !window.AudioWorkletNode) return;
context = new Context({ latencyHint: 'interactive' });
const [bytes] = await Promise.all([
fetch(`./pkg/sound.wasm?v=${BUILD}`).then(r => { if (!r.ok) throw new Error(`sound ${r.status}`); return r.arrayBuffer(); }),
context.audioWorklet.addModule(`./sound.js?v=${BUILD}`),
]);
node = new AudioWorkletNode(context, 'pour', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { bytes } });
node.connect(context.destination);
for (const words of waiting) node.port.postMessage(words);
waiting = null;
await Promise.all(VOICES.map(async (name, id) => {
const data = await fetch(`./voice/${name}.ogg?v=${BUILD}`).then(r => r.arrayBuffer());
const { rate, samples } = await voiceOf(data);
if (samples.length) node.port.postMessage({ id, rate, samples }, [samples.buffer]);
}));
}
let reads;
const reader = new Promise(r => { reads = r; });
async function voiceOf(data) {
try {
const v = await new Promise((yes, no) => context.decodeAudioData(data.slice(0), yes, no));
return { rate: v.sampleRate, samples: v.getChannelData(0).slice() };
} catch {
const all = (await reader)(new Uint8Array(data));
return { rate: all[0], samples: all.slice(1) };
}
}
const ready = sound().catch(e => console.warn('no sound: ' + (e && e.message || e)));
function wake() {
if (context && context.state !== 'running' && document.visibilityState === 'visible') context.resume().catch(() => {});
}
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, wake, { passive: true });
document.addEventListener('visibilitychange', () => {
if (!context) return;
if (document.visibilityState === 'hidden') context.suspend().catch(() => {}); else wake();
});
const pipes = new Map();
if (window.GPUDevice?.prototype.createRenderPipelineAsync) {
const plain = GPUDevice.prototype.createRenderPipeline;
GPUDevice.prototype.createRenderPipeline = function (d) {
if (!d.label.startsWith('~')) return plain.call(this, d);
const p = pipes.get(d.label);
if (p) { pipes.delete(d.label); return p.done ?? plain.call(this, d); }
const begun = {};
pipes.set(d.label, begun);
this.createRenderPipelineAsync(d).then(done => { begun.done = done; }, () => { begun.failed = true; });
return {};
};
}
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
document.body.append(probe);
globalThis.pourHost = {
hear(words) {
if (waiting) { if (waiting.length < 400) waiting.push(words); } else if (node) node.port.postMessage(words);
},
buzz(pattern) { try { navigator.vibrate?.(Array.from(pattern)); } catch { /* not allowed */ } },
recall() { try { return localStorage.getItem(KEY) ?? ''; } catch { return kept ?? ''; } },
remember(text) { kept = text; try { localStorage.setItem(KEY, text); } catch { /* private: it lasts as long as the page */ } },
safe() {
const s = getComputedStyle(probe);
return new Float32Array([s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(v => parseFloat(v) || 0));
},
today() { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); },
made(name) { const p = pipes.get(name); return !p || !!(p.done || p.failed); },
progress(first, all) { dispatchEvent(new CustomEvent('lelelilo-progress', { detail: { first, all } })); },
reads: how => reads(how),
state() { return { sound: context ? context.state : 'none', ready: !!node }; },
ready,
};
