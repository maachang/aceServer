-- 楽曲生成履歴・管理テーブル (data/songs.sqlite3)
-- caption / lyrics / vocal_language / duration / seed は入力値、
-- generated_* は /lm が生成・補完した値 (歌詞が空欄なら LLM が作成した歌詞が入る)
CREATE TABLE IF NOT EXISTS songs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    caption TEXT NOT NULL,
    lyrics TEXT DEFAULT '',
    vocal_language TEXT DEFAULT '',
    duration REAL DEFAULT 0,
    seed INTEGER DEFAULT -1,
    generated_caption TEXT DEFAULT '',
    generated_lyrics TEXT DEFAULT '',
    bpm INTEGER DEFAULT 0,
    keyscale TEXT DEFAULT '',
    timesignature TEXT DEFAULT '',
    inference_steps INTEGER DEFAULT 8,
    guidance_scale REAL DEFAULT 1.0,
    shift REAL DEFAULT 3.0,
    audio_path TEXT NOT NULL,            -- data/audio 配下のファイル名
    audio_format TEXT DEFAULT 'mp3',
    server_url TEXT DEFAULT '',
    generation_time_ms INTEGER DEFAULT 0,
    parent_id INTEGER DEFAULT NULL,      -- 「編集して作り直す」の元になった曲の ID (元の曲は残る。削除済みの場合は参照だけが残る)
    idea TEXT DEFAULT '',                -- AI アシストに入力した「作りたい曲のイメージ」(日本語。一覧の見出し・編集時の復元に使う)
    title TEXT DEFAULT '',               -- 曲のタイトル (任意。一覧・詳細に表示・検索対象)
    memo TEXT DEFAULT '',                -- 履歴ごとの自由メモ (一覧に表示・検索対象)
    stars INTEGER DEFAULT 0,             -- 履歴(版)ごとの星評価 0=未評価 / 1〜5
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_songs_created_at ON songs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_songs_parent_id ON songs(parent_id);
