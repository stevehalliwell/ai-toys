const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const script = fs.readFileSync('blabber-bot/radio.js', 'utf8');

test('cold start, local speech, optional model and stop/restart', async () => {
  const nodes = Object.fromEntries('toggle voice enable air line speech model download transcript build topic station'.split(' ').map(id => [id, {
    textContent: '', value: '', disabled: false, children: [], classList: {toggle(){}}, setAttribute(){}, replaceChildren(){this.children=[];}, append(item){item.remove=()=>this.children.splice(this.children.indexOf(item),1);this.children.push(item);}, get firstElementChild(){return this.children[0];}
  }]));
  const lineNode=nodes.line, root={};
  let width=235, height=224;
  lineNode.style={};
  const fontSize = node => node === root ? 16 : Number.parseFloat(node.style.fontSize || "25.6px");
  Object.defineProperties(lineNode,{
    clientHeight:{get:()=>height},
    scrollHeight:{get:()=>{
      const size=fontSize(lineNode);
      const columns=Math.max(1,Math.floor(width/(size*.54)));
      return Math.ceil(lineNode.textContent.length/columns)*size*1.4;
    }}
  });
  let resized;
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
  const checkOutputLanguage = options => {
    assert.equal(JSON.stringify(options.expectedOutputs), '[{"type":"text","languages":["en"]}]');
  };
  let draw=0, picks=0;
  const context = {
    Math: Object.assign(Object.create(Math),{random:()=>{picks++;return draw;}}),
    window: {getComputedStyle: node=>({fontSize:fontSize(node)+'px'}),speechSynthesis:{getVoices:()=>voices, addEventListener(){},
      speak(u){assert(!playing,'no overlapping speech');playing=u;calls.push(u);},cancel(){playing=undefined;}}},
    LanguageModel: {availability:async options=>{checkOutputLanguage(options);return 'downloadable';},create:async options=>{checkOutputLanguage(options);return model;}},
    SpeechSynthesisUtterance: class{constructor(text){this.text=text;}},
    ResizeObserver: class{constructor(fn){resized=fn;} observe(){}},
    document:{documentElement:root,getElementById:id=>nodes[id],createElement:()=>({})},
    AbortController,setTimeout,clearTimeout
  };
  vm.runInNewContext(script,context);await flush();
  // Simulated layout: fit long copy, expand after resize, and never
  // shrink type below the accessible floor on exceptionally narrow screens.
  const sample = "A very long broadcast sentence. ".repeat(9);
  const fit = text => vm.runInNewContext("display(" + JSON.stringify(text) + ")", context);
  fit(sample);
  assert.equal(lineNode.clientHeight,224);
  assert.ok(fontSize(lineNode)<25.6);
  assert.ok(lineNode.scrollHeight<=height);
  width=660;resized();assert.ok(fontSize(lineNode)>21);
  width=90;resized();assert.equal(fontSize(lineNode),15);
  assert.ok(lineNode.scrollHeight>height);
  fit("Short.");assert.equal(lineNode.style.fontSize,"");
  width=235;resized();
  const finish = () => {const u=playing;playing=undefined;u.onend();};
  const opening = "Our thoughts are with the USB cable that was upside down all three times.";
  assert.equal(picks,1);
  assert.match(nodes.topic.value,/Host Thoughts & Prayers for a USB cable/);
  const expansion = "For it did not know that you needed to urgently print a document so you could sign it and then fax it back to your realestate agent before closing time.";
  voices=[{name:'Remote',lang:'en-US',localService:false}];
  nodes.toggle.onclick();
  assert.equal(nodes.line.textContent, opening);
  await advance(25000);
  assert.equal(calls.length,0);
  assert.equal(prompts.length,0);
  assert.equal(nodes.transcript.children.length,1);
  assert.match(nodes.air.textContent,/WAITING FOR CHROME AI/);
  voices.push({name:'Local',lang:'en-GB',localService:true});
  await nodes.enable.onclick();await flush();
  assert.match(prompts.at(-1),/that exact mishap/);
  assert.ok(prompts.at(-1).includes(opening));
  fulfill(expansion);await flush();
  assert.equal(playing.text,expansion);
  assert.equal(playing.voice.name,'Local');
  assert.match(prompts.at(-1),/mock-solemn/);
  assert.ok(prompts.at(-1).includes(expansion));
  const stationSession = sessionIds.at(-1);
  const consequence = "We ask for strength for the fax machine, which had already begun warming its rollers.";
  const beforeBuffer = prompts.length;
  fulfill(consequence);await flush();
  assert.equal(playing.text,expansion);
  assert.equal(nodes.transcript.children.length,2);
  assert.equal(prompts.length,beforeBuffer,'only one line ahead');
  finish();await advance(299);
  assert.equal(playing,undefined);
  await advance(1);
  assert.equal(playing.text,consequence);
  assert.equal(sessionIds.at(-1),stationSession);
  // Repeated output retries without overwriting the last spoken line.
  fulfill(consequence);await flush();
  finish();await advance(300);
  assert.equal(nodes.line.textContent,consequence);
  assert.match(nodes.model.textContent,/repeated/);
  await advance(900);
  assert.notEqual(sessionIds.at(-1),stationSession);
  assert.ok(prompts.at(-1).includes(consequence));
  const stale = fulfill;
  nodes.toggle.onclick();
  nodes.toggle.onclick();await flush();
  assert.equal(playing.text,opening);
  assert.ok(prompts.at(-1).includes(opening),'prefetch starts during the opener again');
  assert.doesNotMatch(prompts.at(-1),/warming its rollers/);
  stale('Must not be spoken or displayed');await flush();
  assert.equal(nodes.transcript.children.length,1);
  fulfill("We pray the fax machine can forgive this delay.");await flush(); // Buffered, but Stop must throw it away.
  nodes.toggle.onclick();await flush();
  assert.equal(nodes.air.textContent,'STANDBY');
  assert.equal(playing,undefined);
  assert.equal(timers.size,0);
  assert.equal(clones,destroyed);

  nodes.topic.value="Moths flying aeroplanes";
  nodes.toggle.onclick();await flush();
  assert.match(prompts.at(-1),/Moths flying aeroplanes/);
  for (let i=0;i<75;i++) {
    const text = "Moth dispatch number "+i+".";
    fulfill(text);await flush();
    if (i > 0) {
      assert.notEqual(nodes.line.textContent,text,'wait until previous speech ends');
      finish();await advance(300);
    }
    assert.equal(playing.text,text);
    if ((i+1)%8===0) {
      assert.notEqual(sessionIds.at(-1),sessionIds.at(-2));
      assert.match(prompts.at(-1),/Moths flying aeroplanes/);
      assert.ok(prompts.at(-1).includes(text));
    } else {
      assert.equal(sessionIds.at(-1),sessionIds.at(-2));
      assert.match(prompts.at(-1),/Say more about what you just said/);
    }
  }
  assert.equal(nodes.transcript.children.length,60);
  const old=fulfill;
  nodes.toggle.onclick();
  nodes.topic.value="Pigeon accountants";
  nodes.toggle.onclick();await flush();
  old("A stale moth that should not enter the pigeon broadcast.");await flush();
  assert.match(prompts.at(-1),/Pigeon accountants/);
  assert.doesNotMatch(prompts.at(-1),/Moth dispatch/);
  const long = "The first pigeon is auditing a breadcrumb. " + "x".repeat(500);
  fulfill(long);await flush();
  assert.equal(nodes.transcript.children.length,1);
  assert.equal(nodes.line.textContent,"The first pigeon is auditing a breadcrumb.");
  assert.match(prompts.at(-1),/The first pigeon is auditing a breadcrumb/);
  assert.doesNotMatch(prompts.at(-1),/xxxx/);
  nodes.toggle.onclick();await flush();
  assert.equal(clones,destroyed);
  assert.equal(picks,1,'Start and Stop never redraw the prefilled prompt');
  nodes.topic.value="";
  nodes.toggle.onclick();
  assert.match(nodes.line.textContent,/Enter a prompt/);
  assert.equal(nodes.air.textContent,'STANDBY');
  const choices = new Set();
  for(let i=0;i<12;i++) {
    draw=(i+.5)/12;
    // Each fresh page chooses one default before any Start click.
    const freshNodes=Object.fromEntries(Object.keys(nodes).map(id=>[id,{...nodes[id],value:"",children:[]}]));
    const fresh={...context,document:{...context.document,getElementById:id=>freshNodes[id]}};
    vm.runInNewContext(script,fresh);await flush();
    const choice=freshNodes.topic.value;
    assert.ok(choice.length>0&&choice.length<=160);
    assert.equal(freshNodes.transcript.children.length,0);
    choices.add(choice);
  }
  assert.equal(choices.size,12);
  assert.ok([...choices].some(prompt=>/live sports commentary.*pigeons/.test(prompt)));
  assert.ok([...choices].some(prompt=>/museum guide/.test(prompt)));
});
