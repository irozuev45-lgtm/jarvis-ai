const $ = id => document.getElementById(id);
const orb = $("orb"), statusEl = $("status"), logEl = $("log");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let wakeMode = false, busy = false, pendingFile = null;

function setState(cls, msg) {
  orb.className = cls;
  statusEl.textContent = msg || "";
}

function addLine(cls, text) {
  const d = document.createElement("div");
  d.className = cls;
  d.textContent = text;
  logEl.appendChild(d);
  logEl.scrollTop = logEl.scrollHeight;
}

function splitSvg(answer) {
  const m = answer.match(/<svg[\s\S]*?<\/svg>/i);
  if (!m) return { text: answer, svg: null };
  const text = answer.replace(m[0], "").trim();
  return { text, svg: m[0] };
}

function addSvg(svg) {
  const img = document.createElement("img");
  img.className = "draw";
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  logEl.appendChild(img);
  logEl.scrollTop = logEl.scrollHeight;
}

$("attach").onclick = () => $("file").click();

$("file").onchange = async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (f.size > 8 * 1024 * 1024) {
    addLine("err", "Файл слишком большой (>8 МБ)");
    return;
  }
  const isText = f.type.startsWith("text/") ||
    /\.(txt|md|json|csv|js|html|css|py)$/i.test(f.name);
  if (isText) {
    pendingFile = { kind: "text", name: f.name, text: await f.text() };
  } else {
    const b64 = await new Promise(res => {
      const r = new FileReader();
      r.onload = () => res(r.result.split(",")[1]);
      r.readAsDataURL(f);
    });
    pendingFile = { kind: "bin", name: f.name, mime: f.type || "application/octet-stream", data: b64 };
  }
  addLine("ai", "Файл прикреплён: " + f.name);
};

async function handle(text) {
  if (busy || !text.trim()) return;
  busy = true;
  addLine("me", text);
  setState("thinking", "Думаю...");
  try {
    const file = pendingFile;
    pendingFile = null;
    const answer = await ask(text, file);
    const part = splitSvg(answer);

    let shown = false;
    const showAnswer = () => {
      if (shown) return;
      shown = true;
      if (part.text) addLine("ai", part.text);
      if (part.svg) addSvg(part.svg);
      setState("speaking", "Говорю...");
    };

    await speak(part.text || "Готово, сэр.", showAnswer);
    showAnswer();
  } catch (e) {
    addLine("err", e.message);
  }
  busy = false;
  setState("", wakeMode ? "Жду слово «Джарвис»" : "Нажми на шар");
}

async function wakeLoop() {
  while (wakeMode) {
    if (busy) { await sleep(300); continue; }
    setState("listening", "Жду слово «Джарвис»");
    let t = "";
    try {
      t = await listenOnce();
    } catch (e) {
      if (e.message === "not-allowed" || e.message === "service-not-allowed") {
        addLine("err", "Нет доступа к микрофону");
        wakeMode = false;
        $("wake").textContent = "Режим «Джарвис»: выкл";
        break;
      }
      await sleep(500);
      continue;
    }
    const i = t.toLowerCase().indexOf("джарвис");
    if (i < 0) continue;
    let cmd = t.slice(i + 7).replace(/^[\s,.:!?-]+/, "").trim();
    if (!cmd) {
      await speak("Слушаю, сэр.");
      try { cmd = await listenOnce(); } catch (e) {}
    }
    await handle(cmd);
  }
  setState("", "Нажми на шар");
}

orb.onclick = async () => {
  if (busy || wakeMode) return;
  stopSpeaking();
  setState("listening", "Слушаю...");
  try {
    const t = await listenOnce();
    if (t) await handle(t);
    else setState("", "Нажми на шар");
  } catch (e) {
    addLine("err", "Микрофон: " + e.message);
    setState("", "Нажми на шар");
  }
};

$("form").onsubmit = e => {
  e.preventDefault();
  const t = $("text").value;
  $("text").value = "";
  handle(t);
};

$("wake").onclick = () => {
  wakeMode = !wakeMode;
  $("wake").textContent = "Режим «Джарвис»: " + (wakeMode ? "вкл" : "выкл");
  if (wakeMode) wakeLoop();
  else stopListening();
};

$("stop").onclick = () => {
  stopSpeaking();
  setState("", wakeMode ? "Жду слово «Джарвис»" : "Нажми на шар");
};

$("key").onclick = () => {
  const k = prompt("Вставь API-ключ:");
  if (k) setKey(k);
};

$("voice").onclick = async () => {
  const n = nextVoice();
  addLine("ai", "Голос: " + n);
  await speak("Здравствуйте, сэр. Это новый голос.");
};

$("clear").onclick = () => {
  clearHistory();
  logEl.innerHTML = "";
};
