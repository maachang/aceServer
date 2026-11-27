# aceServer

`aceServer` は、[acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) の API サーバー（`ace-server`）と連携し、Web ブラウザから楽曲（ボーカル曲・インスト曲）を生成・再生・履歴管理できる Web アプリケーションです。

軽量 Web フレームワーク「[maachang](https://github.com/maachang/maachang)」（Bun.serve ベース）で構築されています。構成の考え方は姉妹プロジェクト `sdServer`（画像生成）と同じです。

---

## 主な機能

- **楽曲生成** (`/generate.html`): **英語のキャプションを自分で書かずに、選んで作ります**。「AI アシスト」（日本語で作りたい曲のイメージ）、スタイル・楽器のチップ、ループ向けのチェックで、曲のスタイルを決め、歌詞・長さ・歌唱言語・シードを指定して生成します。実際に ace-server へ渡すキャプションは、生成するときに「AI アシストの提案 + 選んだチップのタグ + ループ向けのタグ」を結合して作ります（「📄 統合された内容を見る」ボタンで確認できます）。
  - 歌詞は**デフォルトで「歌詞なし（インスト）」**です。歌詞欄が空欄、または「🎹 歌詞なし」にチェックがある場合は `[Instrumental]` として生成します。歌詞を入力するとチェックが外れて歌詞ありになります。AI アシストが歌詞を提案した場合も歌詞ありに切り替わります。
  - **AI の処理は、押さなくても生成時に自動で行います**: 「✨ 提案を作成」（AI アシスト）と「✨ AI に提案してもらう」（スタイル・楽器）は、押すと今すぐ動きます。**押していない場合は、生成ボタンを押したときに自動で行ってから生成します**（生成中ダイアログに「AI が曲のスタイルを考えています」などと表示）。すでに押した処理は繰り返しません。**押したあとに AI アシストの入力を編集した場合は、押していない扱いに戻り**、生成時にもう一度行います。編集で開いた曲は、行った扱いです。生成時の自動の AI アシストは**英語のキャプションだけ**を作り、歌詞・長さ・歌唱言語は画面の入力欄の値をそのまま使います（「提案を作成」ボタンを押したときは、これまで通り歌詞・長さ・歌唱言語も入力欄に反映します）。自動のスタイル提案が失敗しても、生成は続けます（次の生成でやり直します）。AI アシスト自体が失敗したときは、生成を始めずにエラーを表示します。
  - **🎛 スタイル・楽器を選んで追加**: 折りたたみから、ジャンル・雰囲気・楽器・サウンド・質感・ボーカル・テンポのチップ（約95個）を ON/OFF します。ON のチップの英語タグは、生成するときにキャプションへ結合します（保存されるキャプションも結合後の文字です）。選択肢は `public/js/styleTags.js` で変更できます。すでに選択条件（ON のチップやループ向け）がある曲を編集で開いたときは、この折りたたみが**開いた状態**で表示されます（何も選んでいないときは閉じたままです）。
  - **タイトルの「✨ AI生成」**（タイトル欄の横）: AI アシストの文章があればそれを、なければキャプションを元に、日本語の短いタイトル（20文字程度）を作ってタイトル欄に入れます（既に入っていれば上書き。あとから手で直せます）。
  - **💾 タイトルの保存**（編集中だけ、タイトル欄の横）: すでにある音楽を開いているとき、タイトル欄にはその音楽の今のタイトルが入り、「💾 保存」でその音楽に直接保存します（一覧の見出しにすぐ反映）。生成するときも、タイトル欄の内容を保存します（新しい版自身はタイトルを持たず、音楽のタイトルは最初の曲のものです）。新規作成（音楽を開いていない）ときは、今まで通り、生成した曲のタイトルになります。
  - **編集で開き直したとき**: 保存されたキャプションのうち、チップと同じタグはそのチップを ON にし（ループ向けのタグが揃っていればループも ON）、残りは裏に保持します。そのためチップを OFF にすれば、そのタグを外せます。
  - **AI アシストの文章の保存**: 生成するとき、AI アシストの欄の文章も曲と一緒に保存します。「編集」で開き直すと、AI アシストの欄に戻ります（保存前に作った曲は、文章がないので戻りません）。
  - **🔁 ループ向けにする**（チェックボックス）: 入れると、生成するときに `seamless loop, steady rhythm, no intro, no fade out` をキャプションへ結合します。ace-server に「ループ」の専用指定はないため、つなぎ目が合うことは保証できません。
  - **🔁 ループ再生**: 履歴のプレイヤーと、生成後の結果のプレイヤーに、ループ再生のチェックボックスがあります。MP3 の性質で、つなぎ目に短い無音が入ることがあります。
  - **✨ AI に提案してもらう**（同じ折りたたみの中）: 「作りたい曲のイメージ」や今の内容から、合うスタイル・楽器・質感を LLM が **画面のチップの中からだけ** 3〜6 個選び、そのチップを ON にします。人が選べないものは提案されません。要らないものはクリックで OFF にできます。歌詞なしのときはボーカルのチップを選びません。
  - 非同期タスク方式です。ブラウザは 1 秒間隔でポーリングし、「歌詞・曲情報の生成 (1/2)」「音声の合成 (2/2)」の進捗と経過秒数を表示します。生成中はキャンセルできます。
- **✨ AI アシスト** (`/generate.html` 上部): 日本語で「作りたい曲のイメージ」を書くと、LLM が **英語キャプション・歌詞・長さ・歌唱言語** を提案して下の入力欄に反映します。確認・編集してから生成します（提案だけでは生成しません）。
  - 歌詞は翻訳せず、歌唱言語（日本語なら日本語）で作成します。インスト希望のときは歌詞が `[Instrumental]` になります。
- **（画面からは外した機能）英語に変換**: キャプションの入力欄をなくしたため、画面の「🌐 英語に変換」ボタンは外しました（API `/api/translate` は残しています）。
- **💡 改善案** (履歴の詳細ダイアログ内): 生成結果（歌詞・BPM・調など）を LLM が見直し、改善ポイントと修正キャプション案を提示します。「この案で編集して作り直す」で生成画面に引き継げます。
- **LLM 設定** (`/models.html`): アシスト・翻訳に使う LLM を、ローカル（Transformers.js / ONNX）・外部 OpenAI 互換サーバー（llama.cpp / Ollama / LM Studio 等）・OpenAI から選択・切替します。
- **楽曲一覧** (`/menu.html`): **1つの音楽につき1枚のカード**を並べます。音楽 = 新規作成で生成した曲と、その「編集して作り直す」で作った版すべてです。版は一覧に出さず、カードの見出しは「タイトル → AI アシストに入れた日本語の文章 → 英語のキャプション」の順で表示し（見出し以外にキャプションの行は出しません）、歌詞の冒頭・BPM・調・日時は最新の版のものです。名前・メモ・見出しは最初の曲のものです。編集の履歴が複数あるときは「🕘 履歴 N 件」と表示します。
  - タイトル・キャプション・歌詞・メモで検索でき（どの版に一致しても対象）、1 ページ 24 件のページ送りです。
  - カードの「✏️ 編集」で編集画面へ、「🗑 削除」で確認ダイアログを出して、その音楽を履歴ごと削除します（確認に履歴の件数を表示）。
  - カードをクリックすると詳細ダイアログ（再生・タイトル/メモ編集・歌詞・パラメータ・💡改善案）が開きます。Esc・背景クリック・✕ で閉じます。
- **履歴（編集画面の左側）**: `/generate.html` の左ペインに、**開いている音楽の履歴だけ**を新しい順に表示します（一覧には出しません）。
  - **再生は上のプレイヤーだけ**: 履歴を開くと、開いている版（なければ最新の版）が上のプレイヤーに入っています（自動では鳴らしません）。上の再生ボタン・音量で操作します。別の版を聴くときは、**履歴の行をクリック**します（再生中なら、切り替えた版もそのまま再生）。履歴の行ごとの ▶ はありません。生成が終わると、新しい曲が上のプレイヤーに入ります。再生に失敗したときは、理由を赤い通知で表示します。
  - **名前のその場変更**: 履歴の名前をクリックすると入力欄になり、Enter かフォーカスを外すと保存、Esc で取り消せます。
  - **履歴は記録です（ここからは編集できません）**: どの版を元にしたか分からなくならないよう、履歴の各行に「編集」はありません。編集は、一覧のカードの「✏️ 編集」で音楽を開いて行います（開くと、その音楽の最新の版が入力欄に入り、生成すると履歴に追加されます）。**📄 詳細**で、メモ・歌詞・パラメータ・💡改善案を確認できます。**🗑 削除**は確認ダイアログを出します（最初の曲は、履歴がある間は単独で削除できません。一覧から音楽ごと削除します）。
  - 新規作成で生成すると新しい音楽になり、続けて生成するとその音楽の履歴に追加されます。別の音楽にするときは、編集バナーの「✕ 編集をやめる」を押します。「📋 一覧へ戻る」で一覧へ戻れます。
  - ダウンロード（MP3）もダイアログから行えます。
- **タイムアウトと中断**（sdServer と同じ考え方）:
  - 生成全体（`/lm` + `/synth` の合計）の最大待機時間は `timeoutMs`（既定 10 分）です。超えると生成を中断し、**ace-server のジョブも中断**して待ち行列を塞ぎません。失敗・キャンセルのときも同様です。
  - ブラウザは 1 秒ごとの短いリクエストで進み具合を聞くため、ブラウザや Nginx の待ち時間には当たりません。ace-server への各リクエストにも短いタイムアウト（投入 10 秒・進捗確認 5 秒）があり、進捗確認の一時的な失敗は無視して続けます。
  - **生成中に画面を離れる**（リンクを押す・再読み込み・タブを閉じる）と、確認を出し、実際に離れたときに生成を中断します（ブラウザを閉じる場合は、ブラウザ標準の確認が出ます）。
  - `timeoutMs` は `conf/aceServer.local.json` で上書きできます（動作確認済み）。
- 生成パラメータは turbo プリセット固定です（`inference_steps=8`, `guidance_scale=1.0`, `shift=3.0`, 出力 MP3）。

---

## 全体構成

```
ブラウザ ──(HTTP)──▶ aceServer (maachang / Bun.serve。ポートは conf/server.json)
                          │  public/api/*.mt.js
                          ├──▶ ace-server (acestep.cpp)  例: http://192.168.0.231:8085
                          └──▶ LLM (翻訳・アシスト用)  ローカル ONNX / 外部 OpenAI 互換 / OpenAI
```

### 生成の流れ (`public/api/generate.mt.js`)
1. `POST /lm` に caption / lyrics / vocal_language / duration / seed を送り、ジョブを投入します。
2. `GET /job?id=N` で `done` になるまで待ち、`GET /job?id=N&result=1` で結果（AceRequest の JSON 配列）を取得します。結果には LLM が生成した歌詞・BPM・調・拍子・オーディオコードが入っています。
3. その結果に turbo プリセットを加えて `POST /synth` に送り、同様にポーリングします。
4. 結果は `multipart/mixed` です。`audio/*` のパートを取り出して `data/audio/` に保存し、メタ情報とあわせて SQLite に記録します。

ace-server は 1 ジョブずつ順番に処理するため、aceServer は生成中に新しい生成を受け付けません（HTTP 409）。

---

## ディレクトリ構成

| パス | 役割 |
|---|---|
| `public/menu.html` / `generate.html` / `models.html` / `index.html` | 画面（`index.html` は `/menu.html` へ転送） |
| `public/css/common.css` / `ace.css` | 共通スタイル（sdServer と同じデザイン）/ aceServer 固有スタイル |
| `public/js/header.js` / `toast.js` | 共通ヘッダー / トースト通知 |
| `public/api/generate.mt.js` | 生成の開始・状態確認・キャンセル |
| `public/api/songs.mt.js` | 一覧取得・検索、単一取得、メモ更新 |
| `public/api/songFile.mt.js` | 音声の再生・ダウンロード（Range 対応） |
| `public/api/delete.mt.js` | 楽曲削除（DB レコードと音声ファイル） |
| `public/api/assist.mt.js` | 日本語のイメージから入力欄の提案を生成 |
| `public/api/translate.mt.js` | 日本語キャプションを英語に変換 |
| `public/api/review.mt.js` | 生成結果の見直し提案 |
| `public/api/models.mt.js` | LLM 設定（プロバイダー切替・モデル管理・接続テスト） |
| `lib/aceClient.js` | ace-server API クライアント（ジョブ投入・ポーリング・multipart 解析） |
| `lib/songModel.js` | SQLite の楽曲テーブル操作・音声ファイル保存 |
| `lib/llm.js` | LLM 基盤（local / external / openai の切替・モデル管理・`runChatCompletion`） |
| `lib/songAssist.js` | 楽曲向けの LLM 処理（キャプション英訳・設定提案・見直し） |
| `validates/song.js` / `assist.js` / `translate.js` / `memo.js` | 各 API のリクエスト検証スキーマ |
| `schema/songs.sql` | `songs` テーブル定義 |
| `conf/aceServer.json` | ace-server の接続先・生成パラメータ |
| `conf/llm.json` | LLM 設定の既定値。UI から変更した内容は `conf/llm.local.json`（Git 管理外）に保存され、そちらが優先される |
| `data/` | `songs.sqlite3`（履歴）、`audio/`（生成した音声）。Git 管理外 |

---

## セットアップ

### 1. ace-server を用意する
acestep.cpp をビルドして `ace-server` を起動します（詳細は [acestep.cpp の README](https://github.com/ServeurpersoCom/acestep.cpp) を参照）。

```bash
./ace-server --models /path/to/models --host 0.0.0.0 --port 8085
```

- モデル（GGUF）は LM・Text encoder・DiT・VAE が必要です。
- 動作確認: `curl http://<host>:8085/health` が `{"status":"ok"}` を返すこと。

### 2. 接続先を設定する
`conf/aceServer.json` の `baseUrl` を ace-server のアドレスにします。

```jsonc
{
  "baseUrl": "http://192.168.0.231:8085",
  "timeoutMs": 600000,       // 生成全体(/lm + /synth の合計)の最大待機時間。超えると中断し、ace-server のジョブも中断する
  "pollIntervalMs": 1000,    // ジョブ状態の確認間隔
  "defaults": { "inference_steps": 8, "guidance_scale": 1.0, "shift": 3.0, "output_format": "mp3" }
}
```

環境ごとに値を変える場合は `conf/aceServer.local.json`（Git 管理外）を作成すると、ローカル値が優先されます。

### 3. LLM を設定する（AI アシスト・英語変換を使う場合）
`/models.html` から次のいずれかを設定します（未設定でも楽曲生成自体は使えます）。

- **外部 OpenAI 互換サーバー**: llama.cpp server / Ollama / LM Studio 等の `endpoint`（例: `http://localhost:8080/v1`）とモデル名を入力し、接続テストで確認します。
- **OpenAI**: API キーとモデル名を入力します。
- **ローカル ONNX**: モデルを選んで常駐化します（初回に Hugging Face から数百 MB〜数 GB をダウンロード）。

プロバイダーは画面で切り替えます。API キー等は `conf/llm.local.json` に保存されます（Git 管理外）。

### 4. 依存パッケージを入れる
ローカル ONNX（Transformers.js）を使うために必要です。

```bash
bun install
```

### 5. 起動する
`maachang` が `PATH` に通っている環境で、プロジェクト直下から実行します。ポートは `conf/server.json` の `port` です。

```bash
maachang              # conf/server.json のポート
maachang -p 8080      # ポート指定
maachang --prod       # 本番モード
```

本番では Nginx のリバースプロキシ（HTTPS 終端）の背後に置く運用を想定しています。

---

## API

すべて JSON 応答です。失敗時は `{ "success": false, "error": "..." }` を返します。

| メソッド・パス | 内容 |
|---|---|
| `POST /api/generate` | 生成開始。body: `caption`(必須), `lyrics`, `duration`(0〜600), `vocal_language`, `seed`, `parent_id`(編集元の曲 ID。任意)。応答: `{ taskId }`。入力エラーは 400、生成中の二重実行は 409 |
| `GET /api/generate?taskId=...` | 状態確認。`status` は `running`（`stage`: `lm` / `synth` / `save`）・`completed`（`data` に保存済み楽曲）・`failed` |
| `POST /api/generate` (`{ action: "cancel", taskId }`) | 生成キャンセル（ace-server 側のジョブも `POST /job?cancel=1` で取り消し） |
| `GET /api/songs?keyword=&limit=&offset=` | 一覧（1つの音楽につき1件。最新の版の内容 + `root_id` / `version_count`）。`limit` は最大 120 |
| `GET /api/songs?music=N` | N が属する音楽の全ての版（古い順）→ `{ root_id, items }` |
| `GET /api/songs?id=N` | 単一取得 → `{ data }` |
| `POST /api/songs` (`{ action: "updateMemo", id, memo }`) | メモ更新 → `{ data }` |
| `POST /api/songs` (`{ action: "updateTitle", id, title }`) | タイトル更新 → `{ data }` |
| `GET /api/songFile?id=N` | 音声再生。`&download=1` でダウンロード。`Range` ヘッダに対応 |
| `POST /api/delete` (`{ id }`) | 1つの版だけ削除（子の版は親へつなぎ直す。履歴がある最初の曲は拒否） |
| `POST /api/delete` (`{ id, scope: "music" }`) | id が属する音楽を全ての版ごと削除 → `{ count }` |
| `POST /api/titleAssist` (`{ idea?, caption? }`) | 日本語のタイトルを提案 → `{ title, source }`（idea があれば idea を、なければ caption を元にする。保存はしない） |
| `POST /api/styleTags` (`{ caption?, idea?, instrumental? }`) | チップの中から合うタグを提案 → `{ tags[], explanation }`（`tags` はチップの英語タグそのもの。保存はしない） |
| `POST /api/assist` (`{ idea }`) | 日本語のイメージから `{ caption(英語), lyrics, duration, vocal_language, explanation }` を提案。生成はしない |
| `POST /api/translate` (`{ text }`) | 日本語キャプションを英語化。`{ translatedText, hasJapanese, changed }`。日本語を含まなければ変換せず `changed: false` |
| `POST /api/review` (`{ id }`) | 生成結果の見直し。`{ advice(日本語), suggested_caption(英語) }` |
| `GET/POST /api/models` | LLM 設定の取得・プロバイダー切替・外部/OpenAI 設定保存・接続テスト・ローカルモデルの管理 |

### 入力項目 (`validates/song.js`)
| 項目 | 内容 |
|---|---|
| `caption` | 必須。最大 2000 文字。曲のスタイル・雰囲気の説明（英語推奨） |
| `lyrics` | 最大 8000 文字。空: LLM が生成 / `[Instrumental]`: インスト |
| `duration` | 秒。0 は LLM が決定（LLM の出力は 10〜600 秒） |
| `vocal_language` | 空（自動）、`ja`、`en`、`zh`、`ko` |
| `seed` | `-1` でランダム |

---

## データ保存

- 履歴: `data/songs.sqlite3`（`songs` テーブル。定義は `schema/songs.sql`）。初回アクセス時に自動作成されます。
- 音声: `data/audio/<タイムスタンプ>_<乱数>.mp3`。`public/` 配下ではないため、`/api/songFile` 経由でのみ取得できます。
- 既存の DB には、起動時に `parent_id` / `memo` カラムが自動で追加されます。
- `songs` テーブルの `caption` / `lyrics` は入力値、`generated_caption` / `generated_lyrics` は `/lm` が生成・補完した値です。

---

## 注意事項

- アシスト・英語変換・見直しは、LLM が未設定または接続できないとエラーになります（楽曲生成自体は影響を受けません）。LLM の出力は JSON として解釈できない場合があり、そのときは「LLM の応答を解釈できませんでした」と表示されるので、もう一度実行してください。
- 認証機能はありません。ace-server 自体にも認証がないため、外部公開する場合は Nginx 側でアクセス制限をかけてください。
- 生成には ace-server 側でモデルのロードが入るため、初回は時間がかかります。
