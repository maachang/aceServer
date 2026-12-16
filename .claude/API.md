# aceServer API 仕様（Claude / AI エージェント向け）

実装（`public/api/*.mt.js`・`validates/*.js`・`lib/*.js`）から起こした仕様。**コードが正**で、食い違いを見つけたらこのファイルを直す。API を追加・変更したら本ファイルも更新すること。

## 共通ルール

- 認証なし。リクエスト・レスポンスとも JSON（`songFile` のみ音声バイナリ）。
- 成功: `{ success: true, ... }` / 失敗: `{ success: false, error: "日本語メッセージ" }`（検証エラーは `errors: [{field, rule, message}]` も付く）。
- ステータス: 400 入力不正 / 404 対象なし / 405 メソッド不可 / 409 生成中で受付不可 / 500 内部エラー。
- 入力検証は `validates/*.js` を `validate.check` で適用（下記の最大長はそのスキーマ値）。
- 「音楽」= 編集元のない曲 + そこから「編集して作り直す」で作った版すべて（`parent_id` でつながる）。一覧は 1 音楽 1 件、版は `?music=` で取る。

## 曲データ（songs 1 行 ＝ 1 版）

DDL は `schema/songs.sql`。主な項目:

| 項目 | 意味 |
|---|---|
| `id` | 版の ID |
| `caption` / `lyrics` / `vocal_language` / `duration` / `seed` | 入力値（歌詞なしは `[Instrumental]`） |
| `generated_caption` / `generated_lyrics` / `bpm` / `keyscale` / `timesignature` | ace-server の `/lm` が補完した値 |
| `inference_steps` / `guidance_scale` / `shift` | turbo 固定値（`conf/aceServer.json` の `defaults`） |
| `audio_path` / `audio_format` | `data/audio/` 内ファイル名 / `mp3` か `wav` |
| `parent_id` | 編集元の曲 ID（なければ null） |
| `stars` | 版ごとの星評価（0=未評価 / 1〜5） |
| `idea` / `title` / `memo` | アシスト入力の日本語イメージ / タイトル / メモ |
| `generation_time_ms` / `created_at` / `updated_at` | 生成時間 / 日時 |

## 曲の生成・管理

### POST /api/generate — 生成開始（非同期）
- body（`validates/song.js`）: `caption`(必須, ≤2000) / `lyrics`(≤8000, 空=LLMが作る, `[Instrumental]`=歌詞なし) / `duration`(0〜600秒, 0=自動) / `vocal_language`(≤10) / `idea`(≤2000) / `title`(≤100) / `seed`(整数, -1=ランダム) / `parent_id`(編集元ID。存在しなければ無視)
- 応答: `{ success, taskId, status: "running" }`
- 別の生成が実行中なら 409（ace-server は 1 ジョブずつ）。
- 内部（`conf.engine` で切り替え。下の「server設定」）:
  - `acestep`（既定）: ace-server `/lm` → `/synth` → 無音カット(`lib/audioTrim.js`) → 保存。
  - `audiocpp`: audio.cpp `POST /v1/tasks/run` 1 回（WAV）→ 無音カット → ffmpeg で mp3 変換（ffmpeg が無い・失敗したときは WAV のまま保存）→ 保存。歌詞・BPM・調の補完は無く、`generated_*` / `bpm` / `keyscale` / `timesignature` は空、`guidance_scale` / `shift` は 0。歌詞が空または `[Instrumental]` のときは歌詞を渡さない（audio.cpp は歌詞なし＝インスト）。`seed`=-1 のときは aceServer が乱数を決めて渡し、保存する。
  - タイムアウトは `conf.timeoutMs`。

### GET /api/generate?taskId=xxx — 進捗確認（ポーリング）
- 実行中: `{ success, taskId, status: "running", stage: "lm"|"synth"|"save"（audio.cpp は "gen"|"save"）, elapsedMs, elapsedSec }`
- 完了: `{ success, taskId, status: "completed", data: <曲データ>, trim?: {before_sec, after_sec} }`
- 失敗: `{ success: false, status: "failed", error }`
- 不明/期限切れ(完了後30分で破棄): 404

### POST /api/generate `{ action: "cancel", taskId }` — キャンセル
- 応答は常に `{ success: true, message }`（`action`/`taskId` はクエリでも可）。

### GET /api/songs — 一覧（1音楽1件）
- query: `keyword`(title/idea/caption/lyrics/generated_lyrics/memo を部分一致) / `limit`(既定20, 1〜120) / `offset`
- 応答: `{ success, items, total, limit, offset }`。items は最新版の内容に `root_id`・`version_count` を足し、`title`/`memo`/`idea` は最初の曲のもの。`best_stars` はその音楽の全版のうち最高の星（0〜5）。

### GET /api/songs?id=N — 単一取得 → `{ success, data }`
### GET /api/songs?music=N — N が属する音楽の全版（古い順）→ `{ success, root_id, items }`
### POST /api/songs — 更新
- `{ action: "updateMemo", id, memo }`（memo ≤1000）→ `{ success, data, message }`
- `{ action: "updateStars", id, stars }`（stars は 0〜5 の整数。0=未評価。`validates/stars.js`）→ 同上
- `{ action: "updateTitle", id, title }`（title ≤100）→ 同上
- それ以外の action は 400。

### GET /api/songFile?id=N — 音声配信
- `audio/mpeg` か `audio/wav`。`Range` 対応（206/416）。`&download=1` で `Content-Disposition: attachment; filename="song_N.mp3"`。
- 音声は `data/audio/` のみ。`public/` には置かない。

### POST /api/delete — 削除
- `{ id }` → その版だけ削除。`{ success, message, new_root_id }`（最初の曲を消した場合、残った最古の版が新しい最初の曲になりタイトル・メモ・idea を引き継ぐ）
- `{ id, scope: "music" }` → N が属する音楽を全版削除。`{ success, count, message }`

## AI アシスト（LLM 利用・どれも何も保存しない）

画面側でプレビュー・編集してから `/api/generate` に渡す。自動生成・自動英訳はしない。LLM は `conf/llm*.json` の設定（local ONNX / external / openai）。

| API | body | 応答 |
|---|---|---|
| POST /api/assist | `idea`(必須, ≤2000), `instrumental?`, `game?` | `{ caption(英), lyrics, duration, vocal_language, explanation }` |
| POST /api/translate | `text`(≤2000) | `{ originalText, translatedText, hasJapanese, changed }`（空文字なら即返却） |
| POST /api/styleTags | `caption?`, `idea?`(どちらか必須), `instrumental?`, `game?` | `{ tags: [英語タグ], explanation }` |
| POST /api/titleAssist | `idea?`, `caption?`(どちらか必須。idea 優先) | `{ title(日本語), source: "idea"|"caption" }` |
| POST /api/review | `{ id }`（生成済みの曲） | `{ advice(日本語), suggested_caption(英) }` |

- 失敗時は 400（検証）/ 500（LLM エラー）。LLM の出力形式が揺れることがあり `lib/songAssist.js` で吸収している。

## LLM モデル管理 `/api/models`

- GET `/api/models` → `{ success, data: <モデル一覧・現在の状態> }`
- GET `/api/models?action=progress` → ダウンロード/ロード進捗 `{ success, data }`
- POST は **`?action=xxx` のクエリ、または body の `action`** で分岐（`/api/models/switch` のようなパスではない）:

| action | body | 内容 |
|---|---|---|
| `switch` | `modelId` | ローカルモデルの切替・ロード |
| `add` | `modelId`, `name?`, `description?`, `dtype?`(既定 q4), `task?` | モデル登録 |
| `switchProvider` | `provider` (`local`/`external`/`openai`) | LLM 提供元の切替 |
| `saveExternal` | `endpoint`, `model`, `apiKey?`, `profile?`(`qwen3.6`(既定)/`qwen4`) | 外部 LLM サーバ設定の保存。`profile=qwen4` のときは、LLM へ `chat_template_kwargs.enable_thinking=false`（推論 OFF）を付けて送り、Qwen4 向けの追加プロンプト（`lib/songAssist.js`）を使う。外部サーバーのときだけ有効（local / openai は常に従来どおり）。GET の `external.profile` で取得 |
| `saveOpenAI` | OpenAI の設定 | OpenAI 設定の保存 |
| `testConnection` | 接続設定（外部は `profile` も） | 接続テスト（失敗は 400） |
| `fetchModels` | 接続設定 | リモートのモデル一覧取得（失敗は 400） |
| `deleteCache` | `modelId` | ダウンロード済みキャッシュのみ削除 |
| `delete` | `modelId`, `deleteCache?`(true で実体も) | モデル設定の削除 |

- `modelId`/`provider` 欠落は 400。未知の action や GET/POST 以外は 405。

## server設定 `/api/serverConfig`（音楽生成サーバの切り替え）

- GET → `{ success, data: { engine: "acestep"|"audiocpp", acestepBaseUrl, audiocppBaseUrl, audiocppModel, audiocppSteps } }`
- POST `?action=save`（または body の `action`）: 保存。すぐ有効（再起動不要）。`conf/aceServer.local.json` に、有効な設定全体へ変更を重ねて書く。生成中は 409。`audiocpp` を選ぶときは接続先とモデル id が必須（400）。
- POST `?action=test`: 入力された接続先へ `GET /health`（audio.cpp はさらに `GET /v1/models` でモデル id の登録も確認）。保存はしない。失敗は 400。
- body は `validates/serverConfig.js`（`engine` 必須。空欄の項目は未入力扱い）。画面は `/server.html`。

## その他

- `GET /api/hello`: フレームワークのサンプル（セッション動作確認用）。本アプリの機能ではない。

## 外部 API: ace-server（acestep.cpp）

接続先は `conf/aceServer.json` の `baseUrl`（1つだけ）。クライアントは `lib/aceClient.js`。

| 呼び出し | 用途 |
|---|---|
| `POST /lm` | 歌詞・メタ・オーディオコード生成 → `{ id }`（ジョブ） |
| `POST /synth` | 音声化（`/lm` の結果 + turbo 固定値 + `output_format`）→ `{ id }` |
| `GET /job?id=` | 状態（`running`/`done`/`failed`/`cancelled`）。1 秒間隔で確認 |
| `GET /job?id=&result=1` | 結果。`/lm` は JSON 配列、`/synth` は multipart/mixed（`audio/*` パートを取り出す） |
| `POST /job?id=&cancel=1` | ジョブ中断（失敗・タイムアウト・キャンセル時に呼ぶ） |
| `GET /health` | 稼働確認 |

## 外部 API: audio.cpp（audiocpp_server）

接続先・モデル id は `conf/aceServer.json` の `audiocpp`（`baseUrl` / `model` / `numInferenceSteps?`）。クライアントは `lib/audiocppClient.js`。仕様の根拠は audio.cpp の `app/server/api.md`（写し: `docs/audio.cpp_api.md`）。

| 呼び出し | 用途 |
|---|---|
| `POST /v1/tasks/run` | `{ model, request: { text, lyrics?, language, seed, duration_sec?, num_inference_steps? }, busy_timeout_ms }`。同期。結果 JSON の `audio` が base64 の WAV |
| `GET /health` / `GET /v1/models` | 稼働確認 / 登録済みモデル id（接続テストで使用） |

- ジョブ状態の確認・中断用の API は無い。タイムアウト・キャンセル時は通信を切るだけで、audio.cpp 側で動いている生成は止まらないことがある。

## 実装上の注意（API を触るとき）

- 生成タスクは `global.__aceTasks`（メモリ上）で管理。サーバ再起動で消える。
- 歌詞が `[Instrumental]` のみのときは、ace-server へ構成の印（`conf.instrumentalLyrics`）を歌詞として渡す。保存する歌詞は `[Instrumental]` のまま。
- ace-server が busy のときの HTTP 503 の挙動は未確認。
