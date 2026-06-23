# ブラウザお助けツール（Chrome拡張 / Manifest V3）

毎日のブラウザ作業を時短する「4つの道具」を1つの拡張機能にまとめました。
ツールバーのアイコン（または `Ctrl+Shift+Y`）から、定型文の挿入・メモ・タブ整理・ページ要約を呼び出せます。

🔗 **紹介ページ:** https://nkikuchisg-commits.github.io/browser-helper-tool/

> 拡張機能はブラウザにインストールして動くため、紹介ページはGitHub Pagesで公開し、
> 拡張本体は下記の手順で読み込みます。

## 機能

| 機能 | 内容 |
|------|------|
| ✍️ 定型文スニペット挿入 | よく使う文章を登録し、入力欄にワンクリック挿入。`{お客様名}` などの変数は挿入時に入力。右クリックから選択テキストを定型文に登録も可能 |
| 📝 クイックメモ／記録 | 選択テキストやメモをページURLと一緒に保存・一覧・コピー・削除。右クリックメニュー対応 |
| 🗂️ タブ整理・一括操作 | 重複タブを閉じる／開いているタブを保存・復元／ドメイン順に並べ替え |
| ✨ ページ要約（AI） | 今見ているページ本文を読み取り、要点を箇条書きに要約（Claude / OpenAI・自分のAPIキー） |

## インストール（開発者モード）

1. このリポジトリを「Code → Download ZIP」でダウンロードして解凍する
2. Chromeで `chrome://extensions` を開き、右上の **「デベロッパーモード」** をオンにする
3. **「パッケージ化されていない拡張機能を読み込む」** をクリックし、`extension` フォルダを選ぶ
4. ツールバーに 🧰 アイコンが表示される（ショートカット `Ctrl+Shift+Y`）

AI要約を使う場合のみ、拡張の「⚙️ 設定」画面でプロバイダ（Claude / OpenAI）とAPIキーを登録してください。

## ファイル構成

```
browser-helper-tool/
├── index.html / style.css   … 紹介ページ（GitHub Pagesで公開）
└── extension/               … 拡張機能本体（chrome://extensions で読み込む）
    ├── manifest.json        … Manifest V3
    ├── popup.html/.css/.js  … ツールバーのポップアップUI（4機能）
    ├── background.js        … service worker（右クリックメニュー・既定データ）
    ├── options.html/.css/.js… 設定（定型文のCRUD・JSON入出力・AI設定）
    └── icons/               … アイコン（16/48/128）
```

## 技術

- Chrome拡張 **Manifest V3**（service worker / action popup / options page / context menus / commands）
- **バニラJavaScript**・外部ライブラリ/フレームワーク不使用
- `chrome.storage.local`：定型文・メモ・タブ・設定の保存
- `chrome.scripting.executeScript`：フォーカス中の入力欄への挿入、選択テキスト・本文の取得
- `chrome.tabs`：重複の削除・保存・復元・並べ替え
- `chrome.contextMenus`：右クリックからメモ／定型文に保存
- AI要約は `fetch` で各社APIに直接接続
  - Claude: `https://api.anthropic.com/v1/messages`（ブラウザ直接接続のため `anthropic-dangerous-direct-browser-access` ヘッダを付与）
  - OpenAI: `https://api.openai.com/v1/chat/completions`

## ⚠️ APIキーの取り扱いについて

AI要約のAPIキーは拡張機能のローカルストレージにのみ保存され、要約時に各社APIへ直接送信されます。
これは「自分のキーを自分のブラウザで使う」個人利用向けの構成です。
**不特定多数に配布して共通キーで使わせるような用途には向きません**（その場合はキーをサーバー側で秘匿してください）。

## 権限について

最小限の権限のみを要求します：
`storage`（データ保存）／`activeTab`・`scripting`（操作中タブへの挿入・本文取得）／
`tabs`（タブ整理）／`contextMenus`（右クリックメニュー）／
`host_permissions` は AI要約のAPI接続先（api.anthropic.com / api.openai.com）に限定。
