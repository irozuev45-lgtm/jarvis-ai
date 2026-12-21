const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let audioCtx = null;
let currentSource = null;
let geminiVoiceIdx = 0;
const GEMINI_VOICES = ["Charon", "Orus", "Fenrir", "Puck"];

function listenOnce() {
  return new Promise((resolve, reject) => {
    if (!SR) return reject(new Error("Нет распознавания речи"));
    rec = new SR();
    rec.lang = (typeof CONFIG !== "undefined" && CONFIG.lang) || "ru-RU";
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

function cleanTextForSpeech(text) {
  return String(text || "")
    .replace(/```[\s\(\S\)]*?```/g, "Код выведен на экран.")
    .replace(/[*#_`~>|]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getStoredKey() {
  if (typeof CONFIG !== "undefined") {
    if (CONFIG.apiKey) return CONFIG.apiKey;
    if (CONFIG.key) return CONFIG.key;
    if (CONFIG.geminiKey) return CONFIG.geminiKey;
  }
  for (let i = 0; i < localStorage.length; i++) {
    const val = localStorage.getItem(localStorage.key(i)) || "";
    if (val.startsWith("AIza") || val.startsWith("AQ.")) return val.trim();
  }
  return "";
}

function playPcmBase64(base64, sampleRate = 24000) {
  return new Promise((resolve) => {
    try {
      const binary = atob(base64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);

      const int16 = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) audioCtx = new Ctx({ sampleRate });
      if (audioCtx.state === "suspended") audioCtx.resume();

      const buffer = audioCtx.createBuffer(1, float32.length, sampleRate);
      buffer.copyToChannel(float32, 0);

      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(audioCtx.destination);
      currentSource = source;

      source.onended = () => {
        currentSource = null;
        resolve();
      };
      source.start();
    } catch (e) {
      resolve();
    }
  });
}

async function speak(text) {
  stopSpeaking();
  const clean = cleanTextForSpeech(text);
  if (!clean) return;

  const apiKey = getStoredKey();
  const voiceName = GEMINI_VOICES[geminiVoiceIdx];

  if (apiKey) {
    try {
      const host = "https://googleapis.com";
      const model = "gemini-2.5-flash-preview-tts";
      const url = `https://${host}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const promptText =
        "Озвучь следующий текст на русском языке спокойным, " +
        "уверенным, глубоким мужским голосом в стиле Джарвиса. " +
        "Просто прочитай текст без лишних слов:\n\n" + clean;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          }
        })
      });

      if (res.ok) {
        const data = await res.json();
        const part = data?.candidates?.[0]?.content?.parts?.find(
          p => p.inlineData?.data
        );
        if (part?.inlineData?.data) {
          await playPcmBase64(part.inlineData.data, 24000);
          return;
        }
      }
    } catch (e) {}
  }

  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "ru-RU";
    u.pitch = 0.75;
    u.rate = 1.06;
    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}

function stopSpeaking() {
  if (currentSource) {
    try { currentSource.stop(); } catch (e) {}
    currentSource = null;
  }
  if (window.speechSynthesis) speechSynthesis.cancel();
}

function nextVoice() {
  geminiVoiceIdx = (geminiVoiceIdx + 1) % GEMINI_VOICES.length;
  return `Нейро-голос: ${GEMINI_VOICES[geminiVoiceIdx]}`;
}
