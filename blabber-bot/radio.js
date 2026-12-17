"use strict";
const OPENING = "Our thoughts are with the USB cable that was upside down all three times.";
const byId = id => document.getElementById(id);
const ui = Object.fromEntries(["toggle","voice","enable","air","line","speech","model","download","transcript","build","topic","station"].map(id => [id,byId(id)]));
const synth = window.speechSynthesis;
const modelApi = globalThis.LanguageModel;
let running = false, voiceOn = true, generation = 0, timer, utterance, model, request;
let modelStarting = false, waitingForModel = false, topic = "", recent = [];
let conversation, conversationTurns = 0;
const CONTINUE = "Interesting. Say more about what you just said. Keep going from where you left off.";
const STATION_CONTINUE = "Stay in character and keep giving thoughts and prayers for this same USB cable. Say more about what just happened: follow a consequence or develop a character. Do not start a new dedication.";
function closeConversation() {
  conversation?.destroy();
  conversation = undefined;
  conversationTurns = 0;
}
function firstPrompt() {
  const premise = topic
    ? "Give one ongoing spoken monologue in response to this listener prompt: " + JSON.stringify(topic)
    : "You host Thoughts & Prayers, a dry, affectionate, mock-solemn radio show. The one ongoing dedication began: "
      + JSON.stringify(OPENING)
      + " Stay in character and keep talking about this same USB cable. Unfold the same incident: invent what the person needed the cable for, what the mishap delayed, or how the people involved reacted. Build on established details. No new dedication, real tragedies, or real people.";
  const brief = premise + " Speak directly to the listener. Give the next one to three spoken sentences (up to 45 words), leaving room to carry on. No headings, labels, markdown, sign-offs or recaps.";
  return !recent.length ? brief
    : brief + " The monologue is already underway. Here are the last lines, in order: "
      + JSON.stringify(recent) + ". Continue directly from the final line; do not restart or repeat it.";
}
function localVoice() {
  const voices = synth?.getVoices().filter(v => v.localService === true) ?? [];
  return voices.find(v => v.lang.toLowerCase().startsWith("en")) ?? null;
}
function showSpeech() {
  ui.speech.textContent = !voiceOn ? "Voice muted." : localVoice() ? "Voice stays on this device." : "Text only: no local English voice found.";
}
function schedule(id, ms) {
  clearTimeout(timer);
  if (running && id === generation) timer = setTimeout(() => next(id), ms);
}
function render(text, id) {
  recent.push(text);
  if (recent.length > 3) recent.shift();
  ui.line.textContent = text;
  const li = document.createElement("li");
  li.textContent = text;
  ui.transcript.append(li);
  if (ui.transcript.children.length > 60) ui.transcript.firstElementChild.remove();
  const voice = voiceOn && localVoice();
  if (!voice) return schedule(id, 4800);
  const current = new SpeechSynthesisUtterance(text);
  utterance = current;
  current.voice = voice;
  current.lang = voice.lang;
  current.rate = .91;
  const done = () => {
    if (utterance !== current) return;
    utterance = undefined;
    schedule(id, 1450);
  };
  current.onend = done;
  current.onerror = done;
  try {
    // Some engines fail to signal completion. Do not overlap utterances.
    timer = setTimeout(() => {
      if (utterance !== current || id !== generation) return;
      utterance = undefined;
      synth.cancel();
      schedule(id, 1450);
    }, Math.max(14000, text.length * 125));
    synth.speak(current);
  } catch { done(); }
}
async function next(id) {
  if (!running || id !== generation) return;
  if (!model) {
    waitingForModel = true;
    ui.air.textContent = "WAITING FOR CHROME AI";
    ui.air.classList.toggle("on", false);
    return;
  }
  waitingForModel = false;
  ui.air.textContent = "ON AIR";
  ui.air.classList.toggle("on", true);
  let text;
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
      const prompt = conversationTurns === 0 ? firstPrompt() : (topic ? CONTINUE : STATION_CONTINUE);
      return turn.prompt(prompt, {signal: controller.signal});
    };
    const result = await Promise.race([
      job(),
      new Promise((_, reject) => {
        abort = () => reject(new Error("Aborted"));
        controller.signal.addEventListener("abort", abort, {once: true});
        limit = setTimeout(() => controller.abort(), 25000);
      })
    ]);
    const clean = String(result).trim().replace(/\s+/g," ").replace(/^["“]|["”]$/g,"");
    if (running && id === generation && !controller.signal.aborted
      && clean && clean.length <= 420 && !recent.includes(clean) && (topic || clean !== OPENING)) {
      text = clean;
      if (conversation === turn) conversationTurns++;
    }
  } catch { /* Retry from the latest aired lines after a failed model turn. */ }
  finally {
    clearTimeout(limit);
    if (abort) controller.signal.removeEventListener("abort", abort);
    if (turn && conversation === turn && !text) closeConversation();
    if (request === controller) request = undefined;
  }
  if (!running || id !== generation) return;
  if (!text) {
    ui.line.textContent = "The local model hasn’t produced a new segment. Retrying…";
    schedule(id, 3500);
    return;
  }
  render(text, id);
}
ui.toggle.onclick = () => {
  if (!running) {
    const chosen = ui.topic.value.trim().slice(0,160);
    if (chosen && !model) {
      ui.line.textContent = modelStarting ? "Chrome is preparing the model. Try Start when it’s ready." : "Custom prompts need Chrome AI. Enable it first, or clear the prompt to hear the USB cable opening.";
      return;
    }
    topic = chosen;
    recent = [];
    ui.transcript.replaceChildren();
    ui.station.textContent = topic || "01 · Thoughts & Prayers";
    if (topic) ui.line.textContent = "The local model is writing the first segment…";
  }
  running = !running;
  waitingForModel = false;
  generation++;
  clearTimeout(timer);
  request?.abort();
  closeConversation();
  if (utterance) { utterance = undefined; synth?.cancel(); }
  ui.topic.disabled = running;
  ui.toggle.textContent = running ? "Stop" : "Start";
  ui.air.textContent = running ? "ON AIR" : "STANDBY";
  ui.air.classList.toggle("on", running);
  if (running) {
    if (topic) next(generation);
    else render(OPENING, generation);
  }
};
ui.voice.onclick = () => {
  voiceOn = !voiceOn;
  ui.voice.textContent = voiceOn ? "Voice on" : "Voice off";
  ui.voice.setAttribute("aria-pressed", String(voiceOn));
  if (!voiceOn && utterance) { utterance = undefined; synth?.cancel(); schedule(generation, 1450); }
  showSpeech();
};
synth?.addEventListener("voiceschanged",showSpeech);
showSpeech();
async function initModel() {
  ui.enable.disabled = true;
  ui.model.textContent = "Checking Chrome’s on-device model…";
  try {
    const availability = await modelApi?.availability();
    if (!["available","downloadable","downloading"].includes(availability)) throw new Error();
    ui.enable.disabled = false;
    ui.model.textContent = availability === "available" ? "Enable Chrome AI to continue the broadcast." : "Enable Chrome AI to let Chrome download its model and continue the broadcast.";
  } catch {
    ui.model.textContent = "Chrome’s on-device model isn’t available here. The USB cable opening can play, but it won’t continue.";
  }
}
ui.enable.onclick = async () => {
  if (model || modelStarting || !modelApi) return;
  modelStarting = true;
  ui.enable.disabled = true;
  ui.model.textContent = "Starting Chrome’s on-device model…";
  try {
    // Call create directly from the click so Chrome can use user activation.
    model = await modelApi.create({monitor(monitor) {
      monitor.addEventListener("downloadprogress", event => {
        ui.download.hidden = false;
        ui.download.value = event.loaded;
        ui.model.textContent = "Downloading Chrome’s on-device model…";
      });
    }});
    ui.enable.textContent = "Chrome AI enabled";
    ui.model.textContent = "Chrome AI enabled. Everything runs on this device.";
    if (running && waitingForModel) next(generation);
  } catch {
    ui.enable.disabled = false;
    ui.model.textContent = "Couldn’t start Chrome AI. You can retry to continue the broadcast.";
  } finally { ui.download.hidden = true; modelStarting = false; }
};
initModel();
