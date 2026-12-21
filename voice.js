const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let ruVoice = null;
let voiceIdx = 0;

function listenOnce() {
  return new Promise((resolve, reject) => {
    if (!SR) return reject(new Error("Нет распознавания речи"));
    rec = new SR();
    rec.lang = CONFIG.lang || "ru-RU";
    rec.interimResults = false;
    rec.onresult = e => resolve(e.results[0][0].transcript);
    rec.onerror = e => reject(new Error(e.error));
    rec.onend = () => resolve("");
    rec.start();
  });
}

function stopListening() {
  try { rec && rec.abort(); } catch (e) {}
}

function getRuVoices() {
  const all = speechSynthesis.getVoices();
  const ru = all.filter(v => v.lang && v.lang.toLowerCase().startsWith("ru"));
  return ru.length ? ru : all;
}

function pickVoice() {
  const list = getRuVoices();
  if (!list.length) return;
  if (!ruVoice) {
    voiceIdx = 0;
    ruVoice = list[0];
  }
}

if (window.speechSynthesis) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function playJarvisPing() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch (e) {}
}

function cleanTextForSpeech(text) {
  return String(text || "")
    .replace(/```[\s\(\S\)]*?```/g, "Код выведен на экран.")
    .replace(/[*#_`~>|]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function speak(text) {
  return new Promise(resolve => {
    if (!window.speechSynthesis) return resolve();
    speechSynthesis.cancel();

    const clean = cleanTextForSpeech(text);
    if (!clean) return resolve();

    playJarvisPing();

    const u = new SpeechSynthesisUtterance(clean);
    u.lang = CONFIG.lang || "ru-RU";
    if (!ruVoice) pickVoice();
    if (ruVoice) u.voice = ruVoice;

    // Глубокий баритон + чёткая подача Джарвиса
    u.pitch = 0.72;
    u.rate = 1.08;
    u.volume = 1.0;

    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}

function stopSpeaking() {
  if (window.speechSynthesis) speechSynthesis.cancel();
}

function nextVoice() {
  if (!window.speechSynthesis) return "Нет синтеза речи";
  const list = getRuVoices();
  if (!list.length) return "Нет русских голосов";
  voiceIdx = (voiceIdx + 1) % list.length;
  ruVoice = list[voiceIdx];
  return ruVoice.name;
}
