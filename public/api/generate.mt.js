/**
 * 楽曲生成実行 API (非同期タスク・ポーリング方式)
 * POST /api/generate                  : 生成開始 (taskId を即時返却)
 * GET  /api/generate?taskId=xxx       : 生成ステータス確認
 * POST /api/generate (action:cancel)  : 生成キャンセル
 *
 * 内部処理 (conf.engine で切り替え。server設定画面から変更):
 *   acestep (既定): ace-server の /lm (歌詞・メタ生成) → /synth (音声化) の 2 段階。
 *   audiocpp      : audio.cpp の POST /v1/tasks/run 1 回 (WAV) → 無音カット → mp3 変換。歌詞・BPM などの補完は無い。
 */

// グローバルタスク管理マップ
if (!global.__aceTasks) {
    global.__aceTasks = new Map();
}

// 30分以上経過した古いタスクの定期クリーンアップ
setInterval(() => {
    const now = Date.now();
    for (const [id, task] of global.__aceTasks.entries()) {
        if (task.status !== 'running' && now - task.createdTime > 30 * 60 * 1000) {
            global.__aceTasks.delete(id);
        }
    }
}, 60000);

/**
 * 生成本体 (バックグラウンド実行)
 */
// 歌詞なし ([Instrumental] だけ) のとき、ace-server へは曲の構成の印を渡す
//   (実験: 4 曲ずつの比較で、途中の無音が 今のまま 1 曲 → 構成の印あり 0 曲。保存する歌詞は [Instrumental] のまま)
const DEFAULT_INSTRUMENTAL_LYRICS = '[Verse - instrumental]\n[Chorus - instrumental]\n[Verse - instrumental]\n[Chorus - instrumental]';
function lmLyrics(lyrics, conf) {
    const l = lyrics || '';
    if (!/^\s*\[instrumental\]\s*$/i.test(l)) return l;
    const v = conf && conf.instrumentalLyrics;
    if (v === false) return l;   // false で無効 (今までどおり [Instrumental] のまま)
    return typeof v === 'string' && v.trim() ? v : DEFAULT_INSTRUMENTAL_LYRICS;
}

async function runTask(task, conf, params, aceClient, songModel, audioTrim, audiocppClient) {
    const engine = conf.engine === 'audiocpp' ? 'audiocpp' : 'acestep';
    const serverName = engine === 'audiocpp' ? 'audio.cpp' : 'ace-server';
    const ac = task.abortController;
    // 生成全体のタイムアウト (/lm と /synth の合計)。超えたら中断し、ace-server のジョブも中断する
    const timeoutMs = conf.timeoutMs !== undefined ? conf.timeoutMs : 600000;
    const timer = timeoutMs > 0 ? setTimeout(() => {
        console.log(`[generate.mt.js] timed out after ${timeoutMs}ms. Canceling ${serverName} job...`);
        task.timedOut = true;
        try { ac.abort(new Error('TIMEOUT')); } catch (e) {}
        if (task.jobId) aceClient.cancelJob(conf, task.jobId);
    }, timeoutMs) : null;
    try {
        let audio = null;
        let lm = {};
        let synthReq = {};
        let format = 'mp3';
        let serverUrl = conf.baseUrl;

        if (engine === 'audiocpp') {
            // ---- audio.cpp : 1 回の呼び出しで音声まで作る (WAV で返る。保存前に mp3 へ変換する) ----
            const acfg = conf.audiocpp || {};
            task.stage = 'gen';
            serverUrl = acfg.baseUrl;
            // seed: 指定なし(-1)のときは、再現できるよう乱数 (0〜4294967295) を決めて渡す
            const seed = params.seed !== undefined && params.seed >= 0 ? params.seed : require('node:crypto').randomInt(0, 4294967296);
            const req = {
                text: params.caption,
                language: params.vocal_language || 'auto',
                seed
            };
            // 歌詞なし ([Instrumental]) は、audio.cpp では歌詞を渡さない (歌詞が空 = インスト)
            if (!/^\s*\[instrumental\]\s*$/i.test(params.lyrics || '') && (params.lyrics || '').trim()) req.lyrics = params.lyrics;
            // 長さ: 指定があればそれ、自動(0)のときは 120 秒 (audio.cpp は LM が無く、渡さないと既定の約300秒で作られるため)
            req.duration_sec = params.duration > 0 ? params.duration : (acfg.defaultDurationSec > 0 ? acfg.defaultDurationSec : 120);
            if (acfg.numInferenceSteps) req.num_inference_steps = acfg.numInferenceSteps;
            const r = await audiocppClient.run(acfg, req, { timeoutMs, signal: ac.signal });
            audio = r.wav;
            lm = { seed };
            synthReq = { inference_steps: acfg.numInferenceSteps || 0, guidance_scale: 0, shift: 0 };
            format = 'wav';
        } else {
            const defaults = conf.defaults || {};

            // ---- 1) /lm : 歌詞・メタ情報・オーディオコード生成 ----
            task.stage = 'lm';
            const lmReq = {
                caption: params.caption,
                lyrics: lmLyrics(params.lyrics, conf),
                vocal_language: params.vocal_language || '',
                duration: params.duration || 0,
                seed: params.seed !== undefined ? params.seed : -1
            };
            task.jobId = await aceClient.startJob(conf, '/lm', lmReq, ac.signal);
            await aceClient.waitDone(conf, task.jobId, ac.signal);
            const lmRes = await aceClient.getResult(conf, task.jobId, ac.signal);
            const lmArr = await lmRes.json();
            if (!Array.isArray(lmArr) || !lmArr[0]) {
                throw new Error('/lm の結果が空でした');
            }
            lm = lmArr[0];

            // ---- 2) /synth : 音声化 (turbo プリセット固定) ----
            task.stage = 'synth';
            synthReq = Object.assign({}, lm, {
                inference_steps: defaults.inference_steps,
                guidance_scale: defaults.guidance_scale,
                shift: defaults.shift,
                output_format: defaults.output_format || 'mp3'
            });
            task.jobId = await aceClient.startJob(conf, '/synth', synthReq, ac.signal);
            await aceClient.waitDone(conf, task.jobId, ac.signal);
            const synthRes = await aceClient.getResult(conf, task.jobId, ac.signal);
            const contentType = synthRes.headers.get('content-type') || '';
            const buf = Buffer.from(await synthRes.arrayBuffer());

            // multipart/mixed から音声パート (audio/*) を取り出す。単一音声ならそのまま使う
            audio = null;
            if (/multipart\//i.test(contentType)) {
                const parts = aceClient.parseMultipart(buf, contentType);
                audio = parts.find(p => /^audio\//i.test(p.headers['content-type'] || ''));
                audio = audio ? audio.body : null;
            } else if (/^audio\//i.test(contentType)) {
                audio = buf;
            }
            if (!audio || audio.length === 0) {
                throw new Error('/synth の結果から音声データを取得できませんでした');
            }
            format = (synthReq.output_format || 'mp3').startsWith('wav') ? 'wav' : 'mp3';
        }

        // ---- 3) 保存 ----
        task.stage = 'save';
        // 最初と最後の無音を切り取る (ace-server は静かな導入部や、終わりの無音を作ることがあるため。失敗したら元の音声のまま)
        const tr = await audioTrim.trimSilence(audio, format, conf.trimSilence);
        audio = tr.buf;
        // audio.cpp は WAV で返るため、acestep.cpp の曲 (mp3) と形式をそろえる (ffmpeg が無い・失敗したときは WAV のまま保存)
        if (engine === 'audiocpp' && format === 'wav') {
            const mp3 = await audioTrim.wavToMp3(audio);
            audio = mp3.buf;
            format = mp3.format;
        }
        const audioPath = songModel.saveAudioFile(audio, format);
        const generationMs = Date.now() - task.startTime;
        const id = songModel.create({
            caption: params.caption,
            lyrics: params.lyrics || '',
            vocal_language: params.vocal_language || '',
            duration: params.duration || 0,
            seed: lm.seed !== undefined ? lm.seed : params.seed,
            generated_caption: lm.caption || '',
            generated_lyrics: lm.lyrics || '',
            bpm: lm.bpm,
            keyscale: lm.keyscale,
            timesignature: lm.timesignature,
            inference_steps: synthReq.inference_steps,
            guidance_scale: synthReq.guidance_scale,
            shift: synthReq.shift,
            audio_path: audioPath,
            audio_format: format,
            server_url: serverUrl,
            generation_time_ms: generationMs,
            title: params.title || '',
            idea: params.idea || '',
            parent_id: params.parent_id || null
        });

        if (task.status === 'running') {
            task.status = 'completed';
            task.result = { data: songModel.getById(id) };
            if (tr.trimmed) task.result.trim = { before_sec: Math.round(tr.beforeSec * 10) / 10, after_sec: Math.round(tr.afterSec * 10) / 10 };
        }
    } catch (e) {
        if (task.status === 'running') {
            task.status = 'failed';
            task.error = task.timedOut
                ? `${serverName} への音楽生成がタイムアウトしました (${Math.round(timeoutMs / 1000)}秒経過。${engine === 'audiocpp' ? '通信を切りました。audio.cpp 側で動いている生成は止まらないことがあります' : 'ace-server のジョブを中断しました'})`
                : (e.message || String(e));
        }
        // 失敗・中断のときは、ace-server に残ったジョブも中断する (待ち行列を塞がないため)
        if (task.jobId) aceClient.cancelJob(conf, task.jobId);
        console.error('[generate.mt.js] task failed:', task.error);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

exports.handler = async function() {
    const validate = $loadLib('validate.js');
    const songSchema = $loadLib('validates/song.js');
    const aceClient = $loadLib('aceClient.js');
    const songModel = $loadLib('songModel.js');
    const audioTrim = $loadLib('audioTrim.js');
    const audiocppClient = $loadLib('audiocppClient.js');
    const conf = $loadConf('aceServer');

    const method = $request.method;
    let body = $request.body || {};
    if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    const taskId = $request.getQuery('taskId', '') || body.taskId || '';
    const action = $request.getQuery('action', '') || body.action || '';

    // キャンセル要求
    if (action === 'cancel') {
        const task = taskId ? global.__aceTasks.get(taskId) : null;
        if (task && task.status === 'running') {
            task.status = 'failed';
            task.error = 'ユーザーによって生成がキャンセルされました';
            try { task.abortController.abort(new Error('CLIENT_ABORTED')); } catch (e) {}
            if (task.jobId) aceClient.cancelJob(conf, task.jobId);
        }
        return { success: true, message: 'キャンセル処理を実行しました' };
    }

    // ステータス確認
    if (method === 'GET' && taskId) {
        const task = global.__aceTasks.get(taskId);
        if (!task) {
            $response.status(404);
            return { success: false, error: '指定された生成タスクが存在しないか、有効期限が切れています' };
        }
        if (task.status === 'running') {
            const elapsedMs = Date.now() - task.startTime;
            return {
                success: true, taskId: task.id, status: 'running', stage: task.stage,
                elapsedMs, elapsedSec: (elapsedMs / 1000).toFixed(1)
            };
        }
        if (task.status === 'completed') {
            return { success: true, taskId: task.id, status: 'completed', ...task.result };
        }
        return { success: false, taskId: task.id, status: 'failed', error: task.error || '楽曲生成に失敗しました' };
    }

    if (method !== 'POST') {
        $response.status(405);
        return { success: false, error: 'Method Not Allowed' };
    }

    // バリデーション
    const checkResult = validate.check(body, songSchema);
    if (!checkResult.valid) {
        $response.status(400);
        return { success: false, errors: checkResult.errors };
    }

    // 音楽生成サーバ(ace-server / audio.cpp)は 1 ジョブずつ処理するため、実行中タスクがあれば受け付けない
    for (const t of global.__aceTasks.values()) {
        if (t.status === 'running') {
            $response.status(409);
            return { success: false, error: '別の楽曲を生成中です。完了後に再度実行してください' };
        }
    }

    // 元の曲 (編集して作り直す) が存在しなければ関連付けしない
    const params = checkResult.data;
    if (params.parent_id && !songModel.getById(params.parent_id)) {
        params.parent_id = null;
    }

    const id = require('node:crypto').randomUUID();
    const task = {
        id,
        status: 'running',
        stage: 'lm',
        jobId: '',
        startTime: Date.now(),
        createdTime: Date.now(),
        abortController: new AbortController(),
        result: null,
        error: ''
    };
    global.__aceTasks.set(id, task);

    // 待たずにバックグラウンド実行 (ブラウザは taskId でポーリング)
    runTask(task, conf, params, aceClient, songModel, audioTrim, audiocppClient);

    return { success: true, taskId: id, status: 'running' };
};
