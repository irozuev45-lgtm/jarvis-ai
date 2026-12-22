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

function cleanTextForSpeech(text) {
  return String(text || "")
    .replace(/```[\s\(\S\)]*?```/g, "Код выведен на экран.")
    .replace(/[*#_`~>|]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function playPcmBase64(base64, onStart, sampleRate = 24000) {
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

      if (typeof onStart === "function") onStart();
      source.start();
    } catch (e) {
      if (typeof onStart === "function") onStart();
      resolve();
    }
  });
}

async function speak(text, onStart) {
  stopSpeaking();
  const clean = cleanTextForSpeech(text);
  if (!clean) {
    if (typeof onStart === "function") onStart();
    return;
  }

  const key = typeof getKey === "function" ? getKey() : "";
  const voiceName = GEMINI_VOICES[geminiVoiceIdx];

  if (key) {
    const ttsModels = [
      "gemini-2.5-flash-preview-tts",
      "gemini-2.5-flash-tts"
    ];

    const promptText =
      "Озвучь этот текст на русском языке спокойным, уверенным, " +
      "глубоким мужским голосом дворецкого Джарвиса. " +
      "Просто прочитай текст без лишних слов:\n\n" + clean;

    for (const model of ttsModels) {
      try {
        const url = [
          "https:/",
          "generativelanguage.googleapis.com",
          "v1beta",
          "models",
          model + ":generateContent"
        ].join("/");

        const res = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": key
          },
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
            await playPcmBase64(part.inlineData.data, onStart, 24000);
            return;
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          const st = document.getElementById("status");
          if (st) st.textContent = "TTS ошибка: " + (errData?.error?.message || res.status);
        }
      } catch (e) {}
    }
  }

  return new Promise((resolve) => {
    if (!window.speechSynthesis) {
      if (typeof onStart === "function") onStart();
      return resolve();
    }
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = CONFIG.lang || "ru-RU";
    u.pitch = 0.75;
    u.rate = 1.06;
    u.onstart = () => { if (typeof onStart === "function") onStart(); };
    u.onend = resolve;
    u.onerror = () => { if (typeof onStart === "function") onStart(); resolve(); };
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
