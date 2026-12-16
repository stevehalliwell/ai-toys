const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const script = fs.readFileSync('public/blabber-bot/radio.js', 'utf8');

test('cold start, local speech, optional model and stop/restart', async () => {
  const nodes = Object.fromEntries('toggle voice enable air line speech model download transcript build'.split(' ').map(id => [id, {
    textContent: '', children: [], classList: {toggle(){}}, setAttribute(){}, append(item){this.children.push(item)}
  }]));
  let voices = [], now = 0, playing, generation = 0, fulfill;
  const calls = [], timers = new Map();
  const setTimeout = (fn, delay) => { const id = ++generation; timers.set(id, {fn, at:now+delay}); return id; };
  const clearTimeout = id => timers.delete(id);
  const flush = async () => { for(let i=0;i<12;i++) await Promise.resolve(); };
  const advance = async ms => {
    const target = now + ms;
    for (;;) {
      const next = [...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next) break;
      timers.delete(next[0]);now=next[1].at;next[1].fn();await flush();
    }
    now=target;
  };
  const model = {prompt:()=>new Promise(resolve => {fulfill=resolve;})};
  const context = {
    window: {speechSynthesis:{getVoices:()=>voices, addEventListener(){},
      speak(u){assert(!playing,'no overlapping speech');playing=u;calls.push(u);},cancel(){playing=undefined;}}},
    LanguageModel: {availability:async()=>'downloadable',create:async()=>model},
    SpeechSynthesisUtterance: class{constructor(text){this.text=text;}},
    document:{getElementById:id=>nodes[id],createElement:()=>({})},
    AbortController,setTimeout,clearTimeout
  };
  vm.runInNewContext(script,context);await flush();
  const finish = () => {const u=playing;playing=undefined;u.onend();};
  nodes.toggle.onclick();assert.match(nodes.line.textContent,/USB cable/);
  voices=[{name:'Remote',lang:'en-US',localService:false}];
  await advance(4800);assert.equal(calls.length,0);
  voices.push({name:'Local',lang:'en-GB',localService:true});
  await advance(4800);assert.equal(calls.length,1);
  await nodes.enable.onclick();assert.equal(calls.length,1);
  finish();await advance(1450);
  fulfill('A solemn salute to the lost left sock.');await flush();
  assert.equal(nodes.transcript.children.length,4);
  assert.deepEqual(calls.map(u=>u.voice.name),['Local','Local']);
  finish();await advance(1450);
  const stale=fulfill;nodes.toggle.onclick();nodes.toggle.onclick();
  assert.equal(nodes.air.textContent,'ON AIR');
  stale('Must not be spoken or displayed');await flush();
  assert.equal(nodes.transcript.children.length,5);
  nodes.toggle.onclick();assert.equal(nodes.air.textContent,'STANDBY');
  assert.equal(playing,undefined);
  assert.equal(timers.size,0);
});
