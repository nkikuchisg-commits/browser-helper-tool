"use strict";

/* 設定画面：定型文のCRUD・JSON入出力・AI設定 */

const $ = (s) => document.querySelector(s);
const store = {
  get: (k) => new Promise((r) => chrome.storage.local.get(k, r)),
  set: (o) => new Promise((r) => chrome.storage.local.set(o, r)),
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const MODELS = {
  claude: [
    ["claude-haiku-4-5", "Claude Haiku 4.5（高速・低コスト）"],
    ["claude-sonnet-4-6", "Claude Sonnet 4.6（バランス）"],
    ["claude-opus-4-8", "Claude Opus 4.8（高品質）"],
  ],
  openai: [
    ["gpt-4o-mini", "GPT-4o mini（高速・低コスト）"],
    ["gpt-4o", "GPT-4o（高品質）"],
  ],
};

/* ---------- 定型文エディタ ---------- */
function addRow(label = "", body = "") {
  const row = document.createElement("div");
  row.className = "snip-row";
  row.innerHTML = `
    <input type="text" class="r-label" placeholder="ラベル（例：署名）">
    <textarea class="r-body" rows="2" placeholder="本文（{お客様名} などの変数も使えます）"></textarea>
    <button class="del-row" title="削除">✕</button>`;
  row.querySelector(".r-label").value = label;
  row.querySelector(".r-body").value = body;
  row.querySelector(".del-row").addEventListener("click", () => row.remove());
  $("#snipEditor").appendChild(row);
}

function collectSnippets() {
  return [...document.querySelectorAll(".snip-row")].map((r) => ({
    id: uid(),
    label: r.querySelector(".r-label").value.trim(),
    body: r.querySelector(".r-body").value,
  })).filter((s) => s.label || s.body.trim());
}

async function loadSnippets() {
  const { snippets = [] } = await store.get("snippets");
  $("#snipEditor").innerHTML = "";
  if (snippets.length) snippets.forEach((s) => addRow(s.label, s.body));
  else addRow();
}

$("#addRow").addEventListener("click", () => addRow());
$("#saveSnips").addEventListener("click", async () => {
  const snippets = collectSnippets();
  await store.set({ snippets });
  status("#snipStatus", `${snippets.length}件の定型文を保存しました`, "ok");
});

$("#exportJson").addEventListener("click", async () => {
  const { snippets = [] } = await store.get("snippets");
  const blob = new Blob([JSON.stringify(snippets, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "snippets.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

$("#importJson").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data)) throw new Error("形式が違います");
      $("#snipEditor").innerHTML = "";
      data.forEach((s) => addRow(s.label || "", s.body || ""));
      status("#snipStatus", `${data.length}件を読み込みました。「保存する」で確定してください`, "ok");
    } catch (err) {
      status("#snipStatus", "JSONを読み込めませんでした：" + err.message, "err");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

/* ---------- AI設定 ---------- */
function fillModels(provider, prefer) {
  const list = MODELS[provider] || [];
  $("#model").innerHTML = list.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
  if (prefer && list.some(([v]) => v === prefer)) $("#model").value = prefer;
}
$("#provider").addEventListener("change", () => fillModels($("#provider").value));

async function loadAi() {
  const { settings = {} } = await store.get("settings");
  $("#provider").value = settings.provider || "claude";
  fillModels($("#provider").value, settings.model);
  $("#apiKey").value = settings.apiKey || "";
}
$("#saveAi").addEventListener("click", async () => {
  const settings = { provider: $("#provider").value, model: $("#model").value, apiKey: $("#apiKey").value.trim() };
  await store.set({ settings });
  status("#aiStatus", "AI設定を保存しました", "ok");
});

function status(sel, msg, kind) {
  const el = $(sel);
  el.textContent = msg;
  el.className = "status " + (kind || "");
  clearTimeout(status._t); status._t = setTimeout(() => { el.textContent = ""; el.className = "status"; }, 4000);
}

loadSnippets();
loadAi();
