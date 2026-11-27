/**
 * 楽曲データモデル (SQLite3: data/songs.sqlite3 / 音声ファイル: data/audio/)
 */
const fs = require('node:fs');
const path = require('node:path');

const DB_PATH = path.join(process.cwd(), 'data', 'songs.sqlite3');
const AUDIO_DIR = path.join(process.cwd(), 'data', 'audio');

function getDb() {
    const dbModule = (typeof $db !== 'undefined')
        ? $db
        : require(path.join(process.env.MAACHANG_HOME, 'src', 'db.js'));
    return {
        get: (sql, params = []) => dbModule.get(sql, params, DB_PATH),
        all: (sql, params = []) => dbModule.all(sql, params, DB_PATH),
        run: (sql, params = []) => dbModule.run(sql, params, DB_PATH),
        exec: (sql) => dbModule.exec(sql, DB_PATH)
    };
}

function initTable() {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.mkdirSync(AUDIO_DIR, { recursive: true });
    const db = getDb();
    const sqlPath = path.join(process.cwd(), 'schema', 'songs.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    // テーブル作成文を先に実行 (インデックスは既存テーブルへのカラム追加後に実行する)
    db.exec(sql.split('CREATE INDEX')[0]);

    // 既存テーブルへのカラム追加マイグレーション
    const cols = (db.all('PRAGMA table_info(songs)') || []).map(c => c.name);
    if (!cols.includes('parent_id')) {
        db.exec('ALTER TABLE songs ADD COLUMN parent_id INTEGER DEFAULT NULL');
    }
    if (!cols.includes('title')) {
        db.exec("ALTER TABLE songs ADD COLUMN title TEXT DEFAULT ''");
    }
    if (!cols.includes('memo')) {
        db.exec("ALTER TABLE songs ADD COLUMN memo TEXT DEFAULT ''");
    }

    db.exec('CREATE INDEX IF NOT EXISTS idx_songs_created_at ON songs(created_at DESC)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_songs_parent_id ON songs(parent_id)');
}

try {
    initTable();
} catch (e) {
    console.error('Error initializing songs table:', e);
}

/** 音声ファイルを data/audio に保存し、ファイル名を返す */
function saveAudioFile(buffer, ext) {
    const crypto = require('node:crypto');
    const safeExt = /^[a-z0-9]{1,5}$/.test(ext) ? ext : 'mp3';
    const name = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${safeExt}`;
    fs.writeFileSync(path.join(AUDIO_DIR, name), buffer);
    return name;
}

/** DB の audio_path から実ファイルパスを得る (ディレクトリ指定は除去) */
function audioFullPath(audioPath) {
    return path.join(AUDIO_DIR, path.basename(audioPath));
}

module.exports = {
    saveAudioFile,
    audioFullPath,

    create(d) {
        const now = new Date().toISOString();
        const r = getDb().run(`
            INSERT INTO songs (
                caption, lyrics, vocal_language, duration, seed,
                generated_caption, generated_lyrics, bpm, keyscale, timesignature,
                inference_steps, guidance_scale, shift,
                audio_path, audio_format, server_url, generation_time_ms, parent_id, memo, title, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            d.caption, d.lyrics || '', d.vocal_language || '', d.duration || 0, d.seed !== undefined ? d.seed : -1,
            d.generated_caption || '', d.generated_lyrics || '', d.bpm || 0, d.keyscale || '', d.timesignature || '',
            d.inference_steps || 0, d.guidance_scale || 0, d.shift || 0,
            d.audio_path, d.audio_format || 'mp3', d.server_url || '', d.generation_time_ms || 0,
            d.parent_id || null, d.memo || '', d.title || '', now, now
        ]);
        return Number(r.lastInsertRowid);
    },

    getById(id) {
        return getDb().get('SELECT * FROM songs WHERE id = ?', [id]);
    },

    find({ keyword = '', limit = 20, offset = 0 } = {}) {
        const db = getDb();
        let where = '';
        const params = [];
        if (keyword && keyword.trim() !== '') {
            where = ' WHERE (title LIKE ? OR caption LIKE ? OR lyrics LIKE ? OR generated_lyrics LIKE ? OR memo LIKE ?)';
            const k = `%${keyword.trim()}%`;
            params.push(k, k, k, k, k);
        }
        const total = db.get('SELECT COUNT(*) AS cnt FROM songs' + where, params).cnt;
        const items = db.all('SELECT * FROM songs' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?', [...params, limit, offset]);
        return { items, total, limit, offset };
    },

    /** メモの更新。更新後のレコードを返す (存在しなければ null) */
    updateMemo(id, memo) {
        const db = getDb();
        const r = db.run('UPDATE songs SET memo = ?, updated_at = ? WHERE id = ?', [memo || '', new Date().toISOString(), id]);
        return r.changes > 0 ? db.get('SELECT * FROM songs WHERE id = ?', [id]) : null;
    },

    /** タイトルの更新。更新後のレコードを返す (存在しなければ null) */
    updateTitle(id, title) {
        const db = getDb();
        const r = db.run('UPDATE songs SET title = ?, updated_at = ? WHERE id = ?', [title || '', new Date().toISOString(), id]);
        return r.changes > 0 ? db.get('SELECT * FROM songs WHERE id = ?', [id]) : null;
    },

    /** レコードと音声ファイルを削除 */
    delete(id) {
        const db = getDb();
        const item = db.get('SELECT * FROM songs WHERE id = ?', [id]);
        if (!item) return false;
        db.run('DELETE FROM songs WHERE id = ?', [id]);
        try { fs.unlinkSync(audioFullPath(item.audio_path)); } catch (e) {}
        return true;
    }
};
