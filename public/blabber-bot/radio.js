"use strict";
const station = {
  prompt: "Write one original, dry, affectionate, mock-solemn radio condolence for a trivial everyday inconvenience, max 22 words. No real tragedies, people, politics, or harassment. No heading, quotes or emoji. Example: Our thoughts are with the USB cable that was upside down all three times.",
  lines: [
    "Our thoughts are with the USB cable that was upside down all three times.",
    "Please spare a thought for the ice cube that took the scenic route under the fridge.",
    "We hold space for everyone whose microwave still says 0:01.",
    "Tonight, we remember the fitted sheet that went into the dryer as a sheet and came out carrying the entire load.",
    "We are thinking of the browser tab whose music has been traced to every other tab.",
    "May the sock found inside a doona cover be reunited with its family.",
    "A moment of silence for the toast that emerged one setting too brave.",
    "Our thoughts are with the teaspoon that slid, handle first, into the yoghurt.",
    "We stand with the person who has now waved back at the person behind them.",
    "The committee extends its sympathies to the egg that was a little too ambitious about the edge of the bench."
  ]
};
const byId = id => document.getElementById(id);
const ui = Object.fromEntries(["toggle","voice","enable","air","line","speech","model","download","transcript","build"].map(id => [id,byId(id)]));
const synth = window.speechSynthesis;
const modelApi = globalThis.LanguageModel;
let running = false, voiceOn = true, generation = 0, timer, utterance, index = 0, model, request;
let modelStarting = false, last = "";
function localVoice() {
  const voices = synth?.getVoices().filter(v => v.localService === true) ?? [];
  return voices.find(v => v.lang.toLowerCase().startsWith("en")) ?? null;
}
function showSpeech() {
  ui.speech.textContent = !voiceOn ? "Voice muted." : localVoice() ? "Voice stays on this device." : "Text only: no local English voice found.";
}
function nextTemplate() {
  let text;
  do { text = station.lines[index++ % station.lines.length]; } while (text === last);
  return text;
}
function schedule(id, ms) {
  clearTimeout(timer);
  if (running && id === generation) timer = setTimeout(() => next(id), ms);
}
function render(text, id) {
  last = text;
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
    }, 14000);
    synth.speak(current);
  } catch { done(); }
}
async function next(id, immediate = false) {
  if (!running || id !== generation) return;
  let text;
  if (model && !immediate) {
    const controller = new AbortController();
    request = controller;
    let limit;
    try {
      const result = await Promise.race([
        model.prompt(station.prompt + " Do not repeat this line: " + last, {signal: controller.signal}),
        new Promise((_, reject) => {
          limit = setTimeout(() => { controller.abort(); reject(new Error("Timed out")); }, 6000);
        })
      ]);
      const clean = String(result).trim().replace(/\s+/g," ").replace(/^["“]|["”]$/g,"");
      if (clean && clean.length <= 220 && clean !== last) text = clean;
    } catch { /* The station can always keep going without the model. */ }
    finally { clearTimeout(limit); if (request === controller) request = undefined; }
  }
  if (running && id === generation) render(text || nextTemplate(), id);
}
ui.toggle.onclick = () => {
  running = !running;
  generation++;
  clearTimeout(timer);
  request?.abort();
  if (utterance) { utterance = undefined; synth?.cancel(); }
  ui.toggle.textContent = running ? "Stop" : "Start";
  ui.air.textContent = running ? "ON AIR" : "STANDBY";
  ui.air.classList.toggle("on", running);
  if (running) next(generation, true);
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
    ui.model.textContent = availability === "available" ? "Chrome AI is ready to enable. Templates are on." : "Templates are on. Enable Chrome AI to let Chrome download its model.";
  } catch {
    ui.model.textContent = "Template broadcast. Chrome’s on-device model isn’t available here.";
  }
}
ui.enable.onclick = async () => {
  if (model || modelStarting || !modelApi) return;
  modelStarting = true;
  ui.enable.disabled = true;
  ui.model.textContent = "Starting Chrome’s on-device model. Templates keep playing.";
  try {
    // Call create directly from the click so Chrome can use user activation.
    model = await modelApi.create({monitor(monitor) {
      monitor.addEventListener("downloadprogress", event => {
        ui.download.hidden = false;
        ui.download.value = event.loaded;
        ui.model.textContent = "Downloading Chrome’s model. Templates keep playing.";
      });
    }});
    ui.enable.textContent = "Chrome AI enabled";
    ui.model.textContent = "Chrome AI enabled for new lines. Everything runs on this device.";
  } catch {
    ui.enable.disabled = false;
    ui.model.textContent = "Couldn’t start Chrome AI. Templates still work; you can retry.";
  } finally { ui.download.hidden = true; modelStarting = false; }
};
initModel();
