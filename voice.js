const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let ruVoice = null;
let voiceIdx = 0;

function listenOnce() {
  return new Promise((resolve, reject) => {
    if (!SR) return reject(new Error("Нет распознавания речи"));
    rec = new SR();
    rec.lang = CONFIG.lang;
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

function pickVoice() {
  const list = speechSynthesis.getVoices().filter(v => v.lang.startsWith("ru"));
  ruVoice = list.find(v => /google/i.test(v.name)) || list[0] || null;
}

if (window.speechSynthesis) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speak(text) {
  return new Promise(resolve => {
    if (!window.speechSynthesis) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = CONFIG.lang;
    if (ruVoice) u.voice = ruVoice;
    u.rate = 1;
    u.pitch = 1;
    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}

function stopSpeaking() {
  if (window.speechSynthesis) speechSynthesis.cancel();
}

function nextVoice() {
  if (!window.speechSynthesis) return "нет озвучки";
  const list = speechSynthesis.getVoices().filter(v => v.lang.startsWith("ru"));
  if (!list.length) return "нет русских голосов";
  voiceIdx = (voiceIdx + 1) % list.length;
  ruVoice = list[voiceIdx];
  return ruVoice.name;
}