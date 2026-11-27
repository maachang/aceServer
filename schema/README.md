# テーブルスキーマ定義 (aceServer)

このディレクトリにはプロジェクトで利用するデータベースのテーブルスキーマ定義（DDL、SQL、テーブル仕様書）を保存・管理します。

- テーブル作成・変更時は、最新の DDL（例: `schema.sql` や `tables.sql`）をここに出力・更新してください。

## テーブル一覧
- `songs.sql` : 楽曲生成履歴 (`data/songs.sqlite3`)。音声ファイル本体は `data/audio/` に保存し、`/api/songFile?id=N` で配信する。`parent_id`（編集元の曲）と `idea`（AI アシストに入れた日本語の文章）と `title`（曲のタイトル）と `memo`（履歴メモ）を持つ。既存 DB へは起動時に自動でカラム追加（`lib/songModel.js`）。
