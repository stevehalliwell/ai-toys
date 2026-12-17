"use strict";
const USB_PROMPT = "Host Thoughts & Prayers for a USB cable that was upside down all three times.";
const USB_OPENING = "Our thoughts are with the USB cable that was upside down all three times.";
const STARTERS = [
  USB_PROMPT,
  "Give live sports commentary on two pigeons trying to claim the same chip.",
  "Present a nature documentary about office workers approaching the microwave at lunchtime.",
  "Be a museum guide in the year 2500 who has badly misunderstood an ordinary TV remote.",
  "Host late-night talkback radio for ghosts who can't get their houses haunted up to code.",
  "Report the weather inside a fridge where a jar of mustard confidently predicts trouble.",
  "Present a town council meeting about whether the moon is allowed to park there overnight.",
  "Read a medieval traffic report for commuters stuck behind a dragon that won't indicate.",
  "Give a space captain's log from a mission to retrieve a sock from behind the washing machine.",
  "Host a cooking show where the chef is one of the ingredients and is trying to change the menu.",
  "Report breaking news from a hotel where the lift has decided to become a concierge.",
  "Give an impossibly earnest real-estate tour of a one-bedroom burrow under a garden shed."
];
let opening = "";
const byId = id => document.getElementById(id);
const ui = Object.fromEntries(["toggle","voice","enable","air","line","speech","model","download","transcript","build","topic","station"].map(id => [id,byId(id)]));
ui.topic.value = STARTERS[Math.floor(Math.random() * STARTERS.length)];
const synth = window.speechSynthesis;
const modelApi = globalThis.LanguageModel;
const modelLanguage = {expectedOutputs: [{type: "text", languages: ["en"]}]};
let running = false, voiceOn = true, generation = 0, timer, utterance, model, request;
let modelStarting = false, topic = "", recent = [];
let readyToPlay = true, buffered, retryTimer, failure = "";
const MODEL_READY = "Chrome AI enabled. Everything runs on this device.";
let conversation, conversationTurns = 0;
const CONTINUE = "Interesting. Say more about what you just said. Keep going from where you left off.";
const STATION_CONTINUE = "Speak only as the dry, mock-solemn Thoughts & Prayers host, as if this tiny mishap were a grave matter. Continue this one dedication from the last line, without changing subjects. Add one concrete, funny consequence or a detail about someone involved. One or two short sentences of spoken dialogue only. No advice, recap, new dedication, or sign-off.";
function closeConversation() {
  conversation?.destroy();
  conversation = undefined;
  conversationTurns = 0;
}
function firstPrompt() {
  const premise = topic
    ? "Give one ongoing spoken monologue in response to this listener prompt: " + JSON.stringify(topic)
    : "You host Thoughts & Prayers, a dry, affectionate, mock-solemn radio show that treats tiny inconveniences with absurd gravity. Address listeners as the host, never as an assistant. The one ongoing dedication began: "
      + JSON.stringify(opening)
      + " Stay in character and keep talking about that exact mishap. Invent what someone needed, what the mishap delayed, or how the people involved reacted. Build on established details. No new dedication, real tragedies, or real people.";
  const brief = premise + " Speak directly to the listener. Give the next one to three spoken sentences (up to 45 words), leaving room to carry on. No headings, labels, markdown, sign-offs or recaps.";
  return !recent.length ? brief
    : brief + " The monologue is already underway. Here are the last lines, in order: "
      + JSON.stringify(recent) + ". Continue directly from the final line; do not restart or repeat it.";
}
function localVoice() {
  const voices = synth?.getVoices().filter(v => v.localService === true) ?? [];
  return voices.find(v => v.lang.toLowerCase().startsWith("en")) ?? null;
}
function fitDisplay() {
  const line = ui.line;
  line.style.fontSize = "";
  if (!line.clientHeight || line.scrollHeight <= line.clientHeight) return;
  let high = parseFloat(window.getComputedStyle(line).fontSize);
  const rootSize = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  let low = Math.min(high, rootSize * .9375);
  line.style.fontSize = low + "px";
  // Keep long text readable, even if a tiny viewport still needs scrolling.
  if (line.scrollHeight > line.clientHeight) return;
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    line.style.fontSize = mid + "px";
    if (line.scrollHeight <= line.clientHeight) low = mid;
    else high = mid;
  }
  line.style.fontSize = low + "px";
}
function display(text) {
  ui.line.textContent = text;
  ui.line.scrollTop = 0;
  fitDisplay();
}
if (typeof ResizeObserver === "function") new ResizeObserver(fitDisplay).observe(ui.line);
if (document.fonts) document.fonts.ready.then(fitDisplay);
function showSpeech() {
  ui.speech.textContent = !voiceOn ? "Voice muted." : localVoice() ? "Voice stays on this device." : "Text only: no local English voice found.";
}
function pump(id) {
  if (!running || id !== generation) return;
  if (readyToPlay && buffered) {
    const text = buffered;
    buffered = undefined;
    render(text, id);
    return;
  }
  if (readyToPlay) {
    ui.air.textContent = !model ? "WAITING FOR CHROME AI" : failure ? "RETRYING" : "WRITING NEXT LINE";
    ui.air.classList.toggle("on", false);
    if (model) ui.model.textContent = failure || MODEL_READY;
  }
  if (model && !buffered && !request && retryTimer === undefined) next(id);
}
function releasePlayback(id, ms) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!running || id !== generation) return;
    readyToPlay = true;
    pump(id);
  }, ms);
}
function render(text, id) {
  readyToPlay = false;
  ui.air.textContent = "ON AIR";
  ui.air.classList.toggle("on", true);
  recent.push(text);
  if (recent.length > 3) recent.shift();
  display(text);
  const li = document.createElement("li");
  li.textContent = text;
  ui.transcript.append(li);
  if (ui.transcript.children.length > 60) ui.transcript.firstElementChild.remove();
  const voice = voiceOn && localVoice();
  if (!voice) {
    releasePlayback(id, 4800);
    pump(id);
    return;
  }
  const current = new SpeechSynthesisUtterance(text);
  utterance = current;
  current.voice = voice;
  current.lang = voice.lang;
  current.rate = .91;
  const done = () => {
    if (utterance !== current) return;
    utterance = undefined;
    releasePlayback(id, 300);
  };
  current.onend = done;
  current.onerror = done;
  try {
    // Some engines fail to signal completion. Do not overlap utterances.
    timer = setTimeout(() => {
      if (utterance !== current || id !== generation) return;
      utterance = undefined;
      synth.cancel();
      releasePlayback(id, 300);
    }, Math.max(14000, text.length * 125));
    synth.speak(current);
  } catch { done(); }
  pump(id);
}
async function next(id) {
  if (!running || id !== generation || !model || request || buffered) return;
  let text, shortened = false, reason = "Chrome couldn’t write the next line. Retrying…";
  const controller = new AbortController();
  request = controller;
  let limit, turn, abort;
  try {
    const job = async () => {
      // Re-anchor the conversation before it runs out of context.
      if (conversation && (conversationTurns >= 8
        || (conversation.contextWindow > 0
          && conversation.contextUsage >= conversation.contextWindow * .7))) closeConversation();
      turn = conversation;
      if (!turn) {
        const active = await model.clone({signal: controller.signal});
        if (controller.signal.aborted || id !== generation) {
          active.destroy();
          throw new Error("Aborted");
        }
        turn = active;
        conversation = active;
      }
      const prompt = conversationTurns === 0 ? firstPrompt() : (topic ? CONTINUE + " Keep the role and format from the listener's prompt: " + JSON.stringify(topic)
        : STATION_CONTINUE + " Original dedication: " + JSON.stringify(opening)
          + ". Last spoken line: " + JSON.stringify(recent.at(-1)));
      return turn.prompt(prompt, {signal: controller.signal});
    };
    const result = await Promise.race([
      job(),
      new Promise((_, reject) => {
        abort = () => reject(new Error("Aborted"));
        controller.signal.addEventListener("abort", abort, {once: true});
        limit = setTimeout(() => {
          reason = "Chrome took too long to write the next line. Retrying…";
          controller.abort();
        }, 25000);
      })
    ]);
    let clean = typeof result === "string" ? result.trim().replace(/\s+/g, " ").replace(/^["“]|["”]$/g, "") : "";
    if (clean.length > 420) {
      // Air only complete sentences from an oversized reply. Re-anchor on
      // what actually aired rather than retaining the unsaid tail.
      const sentences = clean.match(/.*?[.!?](?=\s|$)/g) ?? [];
      clean = "";
      for (const sentence of sentences) {
        const joined = (clean + " " + sentence.trim()).trim();
        if (joined.length > 420) break;
        clean = joined;
      }
      shortened = true;
    }
    const key = line => line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (running && id === generation && !controller.signal.aborted) {
      if (!key(clean)) reason = "Chrome returned no usable line. Retrying…";
      else if (recent.some(line => key(line) === key(clean)) || (!topic && key(clean) === key(opening))) {
        reason = "Chrome repeated a line. Retrying…";
      } else {
        text = clean;
        if (conversation === turn) conversationTurns++;
      }
    }
  } catch { /* Retry from the latest aired lines after a failed model turn. */ }
  finally {
    clearTimeout(limit);
    if (abort) controller.signal.removeEventListener("abort", abort);
    if (turn && conversation === turn && (!text || shortened)) closeConversation();
    if (request === controller) request = undefined;
  }
  if (!running || id !== generation) return;
  if (!text) {
    failure = reason;
    retryTimer = setTimeout(() => {
      if (!running || id !== generation) return;
      retryTimer = undefined;
      pump(id);
    }, 1200);
  } else {
    failure = "";
    ui.model.textContent = MODEL_READY;
    buffered = text;
  }
  pump(id);
}
ui.toggle.onclick = () => {
  if (!running) {
    const chosen = ui.topic.value.trim().slice(0,160);
    if (!chosen) { display("Enter a prompt to start your broadcast."); return; }
    const isThoughts = chosen === USB_PROMPT;
    if (!isThoughts && !model) {
      display(modelStarting ? "Chrome is preparing the model. Try Start when it’s ready." : "Enable Chrome AI to start your broadcast.");
      return;
    }
    topic = isThoughts ? "" : chosen;
    opening = isThoughts ? USB_OPENING : "";
    recent = [];
    ui.transcript.replaceChildren();
    ui.station.textContent = topic || "01 · Thoughts & Prayers";
    if (topic) display("The local model is writing the first segment…");
  }
  running = !running;
  generation++;
  clearTimeout(timer);
  clearTimeout(retryTimer);
  retryTimer = undefined;
  readyToPlay = true;
  buffered = undefined;
  failure = "";
  if (model) ui.model.textContent = MODEL_READY;
  request?.abort();
  request = undefined;
  closeConversation();
  if (utterance) { utterance = undefined; synth?.cancel(); }
  ui.topic.disabled = running;
  ui.toggle.textContent = running ? "Stop" : "Start";
  ui.air.textContent = running ? "ON AIR" : "STANDBY";
  ui.air.classList.toggle("on", running);
  if (running) {
    if (topic) pump(generation);
    else render(opening, generation);
  }
};
ui.voice.onclick = () => {
  voiceOn = !voiceOn;
  ui.voice.textContent = voiceOn ? "Voice on" : "Voice off";
  ui.voice.setAttribute("aria-pressed", String(voiceOn));
  if (!voiceOn && utterance) { utterance = undefined; synth?.cancel(); releasePlayback(generation, 300); }
  showSpeech();
};
synth?.addEventListener("voiceschanged",showSpeech);
showSpeech();
async function initModel() {
  ui.enable.disabled = true;
  ui.model.textContent = "Checking Chrome’s on-device model…";
  try {
    const availability = await modelApi?.availability(modelLanguage);
    if (!["available","downloadable","downloading"].includes(availability)) throw new Error();
    ui.enable.disabled = false;
    ui.model.textContent = availability === "available" ? "Enable Chrome AI to continue the broadcast." : "Enable Chrome AI to let Chrome download its model and continue the broadcast.";
  } catch {
    ui.model.textContent = "Chrome’s on-device model isn’t available here. The Thoughts & Prayers opener can play, but other shows need Chrome AI.";
  }
}
ui.enable.onclick = async () => {
  if (model || modelStarting || !modelApi) return;
  modelStarting = true;
  ui.enable.disabled = true;
  ui.model.textContent = "Starting Chrome’s on-device model…";
  try {
    // Call create directly from the click so Chrome can use user activation.
    model = await modelApi.create({...modelLanguage, monitor(monitor) {
      monitor.addEventListener("downloadprogress", event => {
        ui.download.hidden = false;
        ui.download.value = event.loaded;
        ui.model.textContent = "Downloading Chrome’s on-device model…";
      });
    }});
    ui.enable.textContent = "Chrome AI enabled";
    ui.model.textContent = MODEL_READY;
    if (running) pump(generation);
  } catch {
    ui.enable.disabled = false;
    ui.model.textContent = "Couldn’t start Chrome AI. You can retry to continue the broadcast.";
  } finally { ui.download.hidden = true; modelStarting = false; }
};
initModel();
