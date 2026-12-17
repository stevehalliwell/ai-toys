const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const script = fs.readFileSync('blabber-bot/radio.js', 'utf8');

test('cold start, local speech, optional model and stop/restart', async () => {
  const nodes = Object.fromEntries('toggle voice enable air line speech model download transcript build topic station'.split(' ').map(id => [id, {
    textContent: '', value: '', disabled: false, children: [], classList: {toggle(){}}, setAttribute(){}, replaceChildren(){this.children=[];}, append(item){item.remove=()=>this.children.splice(this.children.indexOf(item),1);this.children.push(item);}, get firstElementChild(){return this.children[0];}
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
  let clones=0, destroyed=0, prompts=[], sessionIds=[];
  const model = {clone:async()=>{const sessionId=++clones;return {prompt:p=>{sessionIds.push(sessionId);prompts.push(p);return new Promise(resolve => {fulfill=resolve;});}, destroy(){destroyed++;}};}};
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
  assert.equal(nodes.transcript.children.length,1);
  nodes.toggle.onclick();assert.equal(nodes.air.textContent,'STANDBY');
  assert.equal(playing,undefined);
  assert.equal(timers.size,0);
  assert.equal(clones,destroyed);
  nodes.topic.value="Moths flying aeroplanes";
  nodes.toggle.onclick();
  await flush();
  assert.match(prompts.at(-1),/Moths flying aeroplanes/);
  const firstSession = sessionIds.at(-1);
  assert.match(prompts.at(-1), /ongoing spoken monologue/);
  for (let i=0;i<75;i++) {
    fulfill("Moth dispatch number "+i);
    await flush();
    assert.equal(nodes.line.textContent,"Moth dispatch number "+i);
    finish();
    await advance(1450);
    if ((i+1)%8 === 0) {
      assert.notEqual(sessionIds.at(-1), sessionIds.at(-2));
      assert.match(prompts.at(-1),/Moths flying aeroplanes/);
      assert.match(prompts.at(-1),new RegExp('Moth dispatch number '+i+'"'));
      assert.match(prompts.at(-1),/Continue directly from the final line/);
      assert.doesNotMatch(prompts.at(-1),/Moth dispatch number 0"/);
    } else {
      assert.equal(sessionIds.at(-1), sessionIds.at(-2));
      assert.equal(prompts.at(-1), "Interesting. Say more about what you just said. Keep going from where you left off.");
    }
    if (i===0) assert.equal(sessionIds.at(-1),firstSession);
  }
  assert.equal(nodes.transcript.children.length,60);
  // A duplicate is never aired, and retry re-anchors on the last aired line.
  fulfill("Moth dispatch number 74");
  await flush();
  assert.equal(nodes.transcript.children.at(-1).textContent,"Moth dispatch number 74");
  assert.match(nodes.line.textContent,/Retrying/);
  await advance(3500);
  assert.match(prompts.at(-1),/Moth dispatch number 74/);
  assert.equal(clones,destroyed+1);
  nodes.toggle.onclick();
  const old=fulfill;
  nodes.topic.value="Pigeon accountants";
  nodes.toggle.onclick();
  await flush();
  old("This stale moth should not enter the pigeon broadcast");
  await flush();
  assert.match(prompts.at(-1),/Pigeon accountants/);
  assert.doesNotMatch(prompts.at(-1),/Moth dispatch/);
  fulfill("The first pigeon is auditing a breadcrumb");
  await flush();
  assert.equal(nodes.transcript.children.length,1);
  assert.equal(nodes.line.textContent,"The first pigeon is auditing a breadcrumb");
  nodes.toggle.onclick();
  assert.equal(clones,destroyed);
});
