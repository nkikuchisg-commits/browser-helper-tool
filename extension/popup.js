"use strict";

/* ブラウザお助けツール — ポップアップ
 * タブ: 定型文 / メモ / タブ整理 / 要約(AI)
 * 外部ライブラリ不使用。 */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* ---------- ストレージ（Promiseラッパ） ---------- */
const store = {
  get: (keys) => new Promise((res) => chrome.storage.local.get(keys, res)),
  set: (obj) => new Promise((res) => chrome.storage.local.set(obj, res)),
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 1700);
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
async function copy(text) { try { await navigator.clipboard.writeText(text); } catch (e) {} }

/* ---------- タブ切替 ---------- */
$$(".p-tab").forEach((btn) => btn.addEventListener("click", () => {
  $$(".p-tab").forEach((b) => b.classList.toggle("active", b === btn));
  $$(".p-panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === btn.dataset.tab));
  if (btn.dataset.tab === "tabs") refreshTabStat();
  if (btn.dataset.tab === "ai") checkAiKey();
}));

$("#openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("#addSnip").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("#aiOpenOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());

/* =========================================================================
 * 定型文スニペット
 * =======================================================================*/
async function renderSnippets() {
  const { snippets = [] } = await store.get("snippets");
  const q = $("#snipSearch").value.trim().toLowerCase();
  const list = snippets.filter((s) => !q || (s.label + s.body).toLowerCase().includes(q));
  const box = $("#snipList");
  if (!list.length) { box.innerHTML = `<p class="p-empty">${snippets.length ? "一致する定型文がありません" : "定型文がありません。設定画面で追加できます。"}</p>`; return; }
  box.innerHTML = "";
  list.forEach((s) => {
    const el = document.createElement("div");
    el.className = "p-item";
    el.innerHTML = `<div class="pi-label"></div><div class="pi-body"></div>
      <div class="pi-row">
        <button class="p-btn p-btn-primary p-btn-mini" data-act="insert">挿入</button>
        <button class="p-btn p-btn-ghost p-btn-mini" data-act="copy">コピー</button>
      </div>`;
    el.querySelector(".pi-label").textContent = s.label;
    el.querySelector(".pi-body").textContent = s.body;
    el.querySelector('[data-act="insert"]').addEventListener("click", () => insertSnippet(s.body));
    el.querySelector('[data-act="copy"]').addEventListener("click", async () => { await copy(applyVars(s.body) || s.body); toast("コピーしました"); });
    box.appendChild(el);
  });
}
$("#snipSearch").addEventListener("input", renderSnippets);

// {変数} を入力で置換（空ならそのまま）
function applyVars(body) {
  const vars = [...new Set((body.match(/\{([^}]+)\}/g) || []))];
  let out = body;
  for (const v of vars) {
    const name = v.slice(1, -1);
    const val = window.prompt(`「${name}」を入力してください`, "");
    if (val === null) return null; // キャンセル
    out = out.split(v).join(val);
  }
  return out;
}

async function insertSnippet(body) {
  const text = applyVars(body);
  if (text === null) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || "")) { await copy(text); toast("このページには挿入できないためコピーしました"); return; }
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: insertIntoActive, args: [text] });
    if (res && res.result) { toast("挿入しました"); window.close(); }
    else { await copy(text); toast("入力欄が見つからずコピーしました"); }
  } catch (e) { await copy(text); toast("挿入できないためコピーしました"); }
}

// ページ側で実行：フォーカス中の入力欄に挿入
function insertIntoActive(text) {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    const pos = start + text.length;
    el.selectionStart = el.selectionEnd = pos;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  if (el.isContentEditable) {
    document.execCommand("insertText", false, text);
    return true;
  }
  return false;
}

/* =========================================================================
 * メモ
 * =======================================================================*/
async function renderMemos() {
  const { memos = [] } = await store.get("memos");
  const box = $("#memoList");
  if (!memos.length) { box.innerHTML = `<p class="p-empty">メモはまだありません</p>`; return; }
  box.innerHTML = "";
  memos.forEach((m) => {
    const d = new Date(m.at);
    const el = document.createElement("div");
    el.className = "p-item";
    el.innerHTML = `<div class="pi-meta">${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}${m.url ? " ・ " + esc(hostOf(m.url)) : ""}</div>
      <div class="pi-body"></div>
      <div class="pi-row">
        <button class="p-btn p-btn-ghost p-btn-mini" data-act="copy">コピー</button>
        ${m.url ? '<button class="p-btn p-btn-ghost p-btn-mini" data-act="open">開く</button>' : ""}
        <button class="p-btn p-btn-ghost p-btn-mini p-btn-danger" data-act="del">削除</button>
      </div>`;
    el.querySelector(".pi-body").textContent = m.text;
    el.querySelector('[data-act="copy"]').addEventListener("click", async () => { await copy(m.text); toast("コピーしました"); });
    const openBtn = el.querySelector('[data-act="open"]');
    if (openBtn) openBtn.addEventListener("click", () => chrome.tabs.create({ url: m.url }));
    el.querySelector('[data-act="del"]').addEventListener("click", () => deleteMemo(m.id));
    box.appendChild(el);
  });
}
function hostOf(url) { try { return new URL(url).hostname; } catch (e) { return ""; } }

async function saveMemo(text) {
  text = (text || "").trim();
  if (!text) { toast("メモが空です"); return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { memos = [] } = await store.get("memos");
  memos.unshift({ id: uid(), text, url: tab ? tab.url : "", at: Date.now() });
  await store.set({ memos: memos.slice(0, 100) });
  $("#memoInput").value = "";
  renderMemos(); toast("保存しました");
}
async function deleteMemo(id) {
  const { memos = [] } = await store.get("memos");
  await store.set({ memos: memos.filter((m) => m.id !== id) });
  renderMemos();
}
$("#memoSave").addEventListener("click", () => saveMemo($("#memoInput").value));
$("#memoFromSel").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || "")) { toast("このページからは取得できません"); return; }
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => String(window.getSelection()) });
    const sel = (res && res.result || "").trim();
    if (sel) $("#memoInput").value = ($("#memoInput").value ? $("#memoInput").value + "\n" : "") + sel;
    else toast("テキストが選択されていません");
  } catch (e) { toast("取得できませんでした"); }
});

/* =========================================================================
 * タブ整理
 * =======================================================================*/
async function refreshTabStat() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const hosts = new Set(tabs.map((t) => hostOf(t.url)));
  $("#tabStat").textContent = `このウィンドウのタブ：${tabs.length}件（${hosts.size}サイト）`;
  const { savedTabs = [] } = await store.get("savedTabs");
  $("#savedTabsBox").innerHTML = savedTabs.length
    ? `<div style="margin-top:8px;font-weight:600;color:var(--text)">保存済み：${savedTabs.length}件</div>` +
      savedTabs.slice(0, 8).map((t) => `<div class="sv-item">${esc(t.title || t.url)}</div>`).join("") +
      (savedTabs.length > 8 ? `<div class="sv-item">…ほか${savedTabs.length - 8}件</div>` : "")
    : "";
}
$("#dedupeTabs").addEventListener("click", async () => {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const seen = new Set(); const dup = [];
  for (const t of tabs) { if (seen.has(t.url)) dup.push(t.id); else seen.add(t.url); }
  if (!dup.length) { toast("重複タブはありません"); return; }
  await chrome.tabs.remove(dup); refreshTabStat(); toast(`${dup.length}件の重複を閉じました`);
});
$("#saveTabs").addEventListener("click", async () => {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const savedTabs = tabs.filter((t) => /^https?:/.test(t.url || "")).map((t) => ({ url: t.url, title: t.title }));
  await store.set({ savedTabs }); refreshTabStat(); toast(`${savedTabs.length}件を保存しました`);
});
$("#restoreTabs").addEventListener("click", async () => {
  const { savedTabs = [] } = await store.get("savedTabs");
  if (!savedTabs.length) { toast("保存したタブがありません"); return; }
  savedTabs.forEach((t) => chrome.tabs.create({ url: t.url, active: false }));
  toast(`${savedTabs.length}件を開きました`);
});
$("#sortTabs").addEventListener("click", async () => {
  const tabs = await chrome.tabs.query({ currentWindow: true, pinned: false });
  const sorted = [...tabs].sort((a, b) => (hostOf(a.url) + a.url).localeCompare(hostOf(b.url) + b.url));
  for (let i = 0; i < sorted.length; i++) {
    try { await chrome.tabs.move(sorted[i].id, { index: -1 }); } catch (e) {}
  }
  refreshTabStat(); toast("ドメイン順に並べ替えました");
});

/* =========================================================================
 * 要約（AI）
 * =======================================================================*/
async function checkAiKey() {
  const { settings = {} } = await store.get("settings");
  $("#aiNoKey").classList.toggle("hidden", !!(settings.apiKey));
}
$("#summarize").addEventListener("click", async () => {
  const { settings = {} } = await store.get("settings");
  if (!settings.apiKey) { checkAiKey(); toast("設定でAPIキーを登録してください"); return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || "")) { toast("このページは要約できません"); return; }
  const out = $("#aiResult");
  out.innerHTML = `<div class="ai-loading">ページを読み取って要約しています…</div>`;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.body.innerText });
    const pageText = (res && res.result || "").replace(/\s+\n/g, "\n").trim().slice(0, 6000);
    if (!pageText) { out.innerHTML = `<div class="ai-error">本文を取得できませんでした。</div>`; return; }
    const summary = await summarize(settings, tab.title || "", pageText);
    out.innerHTML = "";
    const head = document.createElement("div");
    head.textContent = summary;
    out.appendChild(head);
    const btn = document.createElement("button");
    btn.className = "p-btn p-btn-ghost p-btn-mini"; btn.textContent = "コピー"; btn.style.marginTop = "8px";
    btn.addEventListener("click", async () => { await copy(summary); toast("コピーしました"); });
    out.appendChild(btn);
  } catch (err) {
    out.innerHTML = `<div class="ai-error">⚠ ${esc(err.message || "要約に失敗しました")}</div>`;
  }
});

async function summarize(settings, title, text) {
  const prompt = `次のWebページの内容を、日本語で要点3〜5個の箇条書きに要約してください。\n\nタイトル：${title}\n\n本文：\n${text}`;
  if (settings.provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "Authorization": "Bearer " + settings.apiKey },
      body: JSON.stringify({ model: settings.model || "gpt-4o-mini", max_tokens: 600, messages: [{ role: "user", content: prompt }] }),
    });
    if (!res.ok) throw new Error(await apiErr(res));
    const data = await res.json();
    return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "(空の応答)";
  }
  // Claude
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": settings.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({ model: settings.model || "claude-haiku-4-5", max_tokens: 600, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) throw new Error(await apiErr(res));
  const data = await res.json();
  if (data.stop_reason === "refusal") throw new Error("AIが安全上の理由で要約を見送りました。");
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n") || "(空の応答)";
}
async function apiErr(res) {
  if (res.status === 401) return "APIキーが正しくないようです（認証エラー）。";
  if (res.status === 429) return "リクエストが多すぎます（レート制限）。少し待って再度お試しください。";
  let d = ""; try { const j = await res.json(); d = (j.error && (j.error.message || j.error.type)) || ""; } catch (e) {}
  return `エラー（${res.status}）${d ? "：" + d : ""}`;
}

/* ---------- 初期描画 ---------- */
renderSnippets();
renderMemos();
