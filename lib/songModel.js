/**
 * 楽曲データモデル (SQLite3: data/songs.sqlite3 / 音声ファイル: data/audio/)
 */
const fs = require('node:fs');
const path = require('node:path');

const DB_PATH = path.join(process.cwd(), 'data', 'songs.sqlite3');
const AUDIO_DIR = path.join(process.cwd(), 'data', 'audio');

// 音楽(最初の曲 + その編集版)のつながりを辿る再帰クエリ。root = 最初の曲の ID
const TREE = `WITH RECURSIVE t(root, id) AS (
    SELECT id, id FROM songs WHERE parent_id IS NULL OR parent_id NOT IN (SELECT id FROM songs)
    UNION ALL
    SELECT t.root, s.id FROM songs s JOIN t ON s.parent_id = t.id
)`;

function getDb() {
    const dbModule = (typeof $db !== 'undefined')
        ? $db
        : require(path.join(process.env.MAACHANG_HOME, 'src', 'db.js'));
    return {
        get: (sql, params = []) => dbModule.get(sql, params, DB_PATH),
        all: (sql, params = []) => dbModule.all(sql, params, DB_PATH),
        run: (sql, params = []) => dbModule.run(sql, params, DB_PATH),
        exec: (sql) => dbModule.exec(sql, DB_PATH),
        transaction: (fn) => dbModule.transaction(fn, DB_PATH)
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
    if (!cols.includes('idea')) {
        db.exec("ALTER TABLE songs ADD COLUMN idea TEXT DEFAULT ''");
    }
    if (!cols.includes('title')) {
        db.exec("ALTER TABLE songs ADD COLUMN title TEXT DEFAULT ''");
    }
    if (!cols.includes('memo')) {
        db.exec("ALTER TABLE songs ADD COLUMN memo TEXT DEFAULT ''");
    }
    if (!cols.includes('stars')) {
        db.exec('ALTER TABLE songs ADD COLUMN stars INTEGER DEFAULT 0');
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
                audio_path, audio_format, server_url, generation_time_ms, parent_id, memo, title, idea, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            d.caption, d.lyrics || '', d.vocal_language || '', d.duration || 0, d.seed !== undefined ? d.seed : -1,
            d.generated_caption || '', d.generated_lyrics || '', d.bpm || 0, d.keyscale || '', d.timesignature || '',
            d.inference_steps || 0, d.guidance_scale || 0, d.shift || 0,
            d.audio_path, d.audio_format || 'mp3', d.server_url || '', d.generation_time_ms || 0,
            d.parent_id || null, d.memo || '', d.title || '', d.idea || '', now, now
        ]);
        return Number(r.lastInsertRowid);
    },

    getById(id) {
        return getDb().get('SELECT * FROM songs WHERE id = ?', [id]);
    },

    /**
     * 一覧用: 「1つの音楽」につき1件を返す。
     * 音楽 = 編集元のない曲(最初の曲) と、そこから「編集して作り直す」で作った版すべて。
     * 返す項目は最新の版の内容 + root_id / version_count、title / memo / idea は最初の曲のもの。
     * keyword は音楽に含まれるどの版にも一致すれば対象とする。
     */
    find({ keyword = '', limit = 20, offset = 0 } = {}) {
        const db = getDb();
        let where = '';
        const params = [];
        if (keyword && keyword.trim() !== '') {
            where = ' WHERE (s.title LIKE ? OR s.idea LIKE ? OR s.caption LIKE ? OR s.lyrics LIKE ? OR s.generated_lyrics LIKE ? OR s.memo LIKE ?)';
            const k = `%${keyword.trim()}%`;
            params.push(k, k, k, k, k, k);
        }
        const total = db.get(`${TREE} SELECT COUNT(DISTINCT t.root) AS cnt FROM t JOIN songs s ON s.id = t.id${where}`, params).cnt;
        const roots = db.all(
            `${TREE} SELECT t.root AS root FROM t JOIN songs s ON s.id = t.id${where}
             GROUP BY t.root ORDER BY (SELECT created_at FROM songs WHERE id = t.root) DESC, t.root DESC LIMIT ? OFFSET ?`,
            [...params, limit, offset]);
        const items = roots.map(r => {
            const versions = this.versionsOf(r.root);
            const first = versions[0];
            const latest = versions[versions.length - 1];
            return { ...latest, root_id: first.id, version_count: versions.length, best_stars: Math.max(...versions.map(v => v.stars || 0)), title: first.title, memo: first.memo, idea: first.idea };
        });
        return { items, total, limit, offset };
    },

    /** ある曲が属する音楽の、最初の曲の ID (親が無い・親が削除済みの曲が最初の曲) */
    rootIdOf(id) {
        const db = getDb();
        let cur = db.get('SELECT id, parent_id FROM songs WHERE id = ?', [id]);
        let guard = 0;
        while (cur && cur.parent_id && guard++ < 1000) {
            const p = db.get('SELECT id, parent_id FROM songs WHERE id = ?', [cur.parent_id]);
            if (!p) break;
            cur = p;
        }
        return cur ? cur.id : null;
    },

    /** ある曲が属する音楽の全ての版を、作成順(古い→新しい)で返す */
    versionsOf(id) {
        const root = this.rootIdOf(id);
        if (!root) return [];
        return getDb().all(
            `WITH RECURSIVE t(id) AS (SELECT id FROM songs WHERE id = ? UNION ALL SELECT s.id FROM songs s JOIN t ON s.parent_id = t.id)
             SELECT * FROM songs WHERE id IN (SELECT id FROM t) ORDER BY created_at ASC, id ASC`, [root]);
    },

    /** メモの更新。更新後のレコードを返す (存在しなければ null) */
    updateMemo(id, memo) {
        const db = getDb();
        const r = db.run('UPDATE songs SET memo = ?, updated_at = ? WHERE id = ?', [memo || '', new Date().toISOString(), id]);
        return r.changes > 0 ? db.get('SELECT * FROM songs WHERE id = ?', [id]) : null;
    },

    /** 星評価の更新 (0=未評価, 1〜5)。更新後のレコードを返す (存在しなければ null) */
    updateStars(id, stars) {
        const db = getDb();
        const r = db.run('UPDATE songs SET stars = ?, updated_at = ? WHERE id = ?', [stars || 0, new Date().toISOString(), id]);
        return r.changes > 0 ? db.get('SELECT * FROM songs WHERE id = ?', [id]) : null;
    },

    /** タイトルの更新。更新後のレコードを返す (存在しなければ null) */
    updateTitle(id, title) {
        const db = getDb();
        const r = db.run('UPDATE songs SET title = ?, updated_at = ? WHERE id = ?', [title || '', new Date().toISOString(), id]);
        return r.changes > 0 ? db.get('SELECT * FROM songs WHERE id = ?', [id]) : null;
    },

    /**
     * 1つの版(曲)を削除。この版から作った版は、この版の親につなぎ直す。
     * 最初の曲に版がぶら下がっている場合は、残った版のうち一番古いものを新しい最初の曲にし、
     * タイトル・メモ・AI アシストの文章 (音楽の情報) を引き継ぐ。
     * 戻り値: false=存在しない / { newRootId } = 削除した (newRootId: 最初の曲を引き継いだ版の ID。最初の曲でなければ 0)
     */
    delete(id) {
        const db = getDb();
        const item = db.get('SELECT * FROM songs WHERE id = ?', [id]);
        if (!item) return false;
        const children = db.all('SELECT * FROM songs WHERE parent_id = ? ORDER BY created_at ASC, id ASC', [id]);
        const isRoot = !item.parent_id || !db.get('SELECT id FROM songs WHERE id = ?', [item.parent_id]);
        let newRootId = 0;
        db.transaction(() => {
            if (children.length > 0 && isRoot) {
                // 一番古い版が新しい最初の曲。音楽の情報を引き継ぎ、ほかの版はその下につなぎ直す
                const nr = children[0];
                newRootId = nr.id;
                const memo = [item.memo, nr.memo].filter(x => x && x.trim()).join('\n');
                db.run('UPDATE songs SET title = ?, idea = ?, memo = ?, parent_id = NULL, updated_at = ? WHERE id = ?',
                    [item.title || nr.title || '', item.idea || nr.idea || '', memo, new Date().toISOString(), nr.id]);
                db.run('UPDATE songs SET parent_id = ? WHERE parent_id = ? AND id != ?', [nr.id, id, nr.id]);
            } else if (children.length > 0) {
                db.run('UPDATE songs SET parent_id = ? WHERE parent_id = ?', [item.parent_id, id]);
            }
            db.run('DELETE FROM songs WHERE id = ?', [id]);
        });
        try { fs.unlinkSync(audioFullPath(item.audio_path)); } catch (e) {}
        return { newRootId };
    },

    /** 曲が属する音楽ごと(全ての版)削除。削除した件数を返す (存在しなければ 0) */
    deleteMusic(id) {
        const versions = this.versionsOf(id);
        const db = getDb();
        versions.forEach(v => {
            db.run('DELETE FROM songs WHERE id = ?', [v.id]);
            try { fs.unlinkSync(audioFullPath(v.audio_path)); } catch (e) {}
        });
        return versions.length;
    }
};
