"use strict";

/* サービスワーカー：初回の既定データ投入＋右クリックメニュー */

const DEFAULT_SNIPPETS = [
  { id: "s1", label: "お礼メール 冒頭", body: "{お客様名}様\n\nいつもお世話になっております。\n株式会社○○の{担当者名}です。" },
  { id: "s2", label: "問い合わせ返信 冒頭", body: "この度はお問い合わせいただき、誠にありがとうございます。" },
  { id: "s3", label: "署名", body: "──────────────\n株式会社○○　{担当者名}\nTEL: 000-0000-0000\nMAIL: example@example.com\n──────────────" },
  { id: "s4", label: "日程調整", body: "下記日程よりご都合のよい日時をお知らせください。\n・○月○日（○）10:00〜\n・○月○日（○）14:00〜" },
];

chrome.runtime.onInstalled.addListener(async () => {
  const { snippets } = await chrome.storage.local.get("snippets");
  if (!snippets) await chrome.storage.local.set({ snippets: DEFAULT_SNIPPETS });

  chrome.contextMenus.create({ id: "save-memo", title: "選択テキストをメモに保存", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "save-snippet", title: "選択テキストを定型文に登録", contexts: ["selection"] });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const text = (info.selectionText || "").trim();
  if (!text) return;

  if (info.menuItemId === "save-memo") {
    const { memos = [] } = await chrome.storage.local.get("memos");
    memos.unshift({ id: Date.now().toString(36), text, url: tab ? tab.url : "", at: Date.now() });
    await chrome.storage.local.set({ memos: memos.slice(0, 100) });
    badge("✓");
  } else if (info.menuItemId === "save-snippet") {
    const { snippets = [] } = await chrome.storage.local.get("snippets");
    const label = text.length > 16 ? text.slice(0, 16) + "…" : text;
    snippets.push({ id: Date.now().toString(36), label, body: text });
    await chrome.storage.local.set({ snippets });
    badge("＋");
  }
});

// 操作のフィードバックをツールバーアイコンに一瞬表示
function badge(txt) {
  chrome.action.setBadgeBackgroundColor({ color: "#1f9d8b" });
  chrome.action.setBadgeText({ text: txt });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 1500);
}
