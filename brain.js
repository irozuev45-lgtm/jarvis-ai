let history = [];

const MODELS = [CONFIG.model, "gemini-3.8-flash"];

async function callModel(model, key) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
    model + ":generateContent";
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: CONFIG.system }] },
      contents: history,
      generationConfig: { maxOutputTokens: CONFIG.maxTokens }
    })
  });
  const data = await r.json();
  return { r, data };
}

async function ask(text, file) {
  const key = getKey();
  if (!key) throw new Error("Нет API-ключа. Нажми «Ключ».");

  const parts = [{ text }];
  if (file && file.kind === "text") {
    parts.unshift({ text: "Файл " + file.name + ":\n" + file.text });
  } else if (file) {
    parts.unshift({ inlineData: { mimeType: file.mime, data: file.data } });
  }

  history.push({ role: "user", parts });
  history = history.slice(-CONFIG.maxHistory);
  while (history.length && history[0].role !== "user") history.shift();

  let last = null;
  for (const model of MODELS) {
    for (let i = 0; i < 2; i++) {
      last = await callModel(model, key);
      if (last.r.ok) break;
      if (![429, 503].includes(last.r.status)) break;
      await new Promise(x => setTimeout(x, 1500));
    }
    if (last.r.ok) break;
  }

  if (!last.r.ok) {
    history.pop();
    throw new Error((last.data.error && last.data.error.message) || "Ошибка " + last.r.status);
  }

  const c = last.data.candidates && last.data.candidates[0];
  const out = (c && c.content && c.content.parts) || [];
  const answer = out.map(p => p.text || "").join("");
  if (!answer) {
    history.pop();
    throw new Error("Пустой ответ");
  }

  if (file && file.kind !== "text") {
    history[history.length - 1] = {
      role: "user",
      parts: [{ text: "[Файл " + file.name + "] " + text }]
    };
  }
  history.push({ role: "model", parts: [{ text: answer }] });
  return answer;
}

function clearHistory() {
  history = [];
}