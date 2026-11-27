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
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_songs_created_at ON songs(created_at DESC);
