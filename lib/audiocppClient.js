/**
 * audio.cpp (audiocpp_server) API クライアント
 *
 * 接続先・モデル id は conf/aceServer.json の audiocpp (運用者が「server設定」画面で管理する固定値。生成リクエストのユーザー入力ではない)。
 * 1 回の POST /v1/tasks/run で曲が作られる (同期。ジョブ番号の確認や中断用の API は無い)。
 *   結果は JSON で、音声は audio に base64 の WAV (PCM16) として入る。
 * 仕様の根拠: audio.cpp の app/server/api.md (POST /v1/tasks/run, TaskRequest, TaskResult)
 */

function url(baseUrl, p) {
    return String(baseUrl).replace(/\/+$/, '') + p;
}

/** 呼び出し元の signal(キャンセル)と、個別のタイムアウトを合わせた signal */
function withTimeout(signal, ms) {
    const t = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([signal, t]) : t;
}

/**
 * 曲を作って WAV を返す
 * @param {object} ac conf.audiocpp ({ baseUrl, model })
 * @param {object} request TaskRequest ({ text, lyrics, language, seed, duration_sec, num_inference_steps })
 * @param {object} opt { timeoutMs, signal }
 * @returns {Promise<{ wav: Buffer, sampleRate: number, channels: number }>}
 */
async function run(ac, request, opt) {
    opt = opt || {};
    if (!ac || !ac.baseUrl) throw new Error('audio.cpp の接続先が設定されていません (server設定)');
    if (!ac.model) throw new Error('audio.cpp のモデル id が設定されていません (server設定)');
    const timeoutMs = opt.timeoutMs || 600000;
    const body = { model: ac.model, request, busy_timeout_ms: timeoutMs };
    const res = await fetch(url(ac.baseUrl, '/v1/tasks/run'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: withTimeout(opt.signal, timeoutMs)
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!res.ok || !json) {
        const msg = json && json.error ? (json.error.message || JSON.stringify(json.error)) : text.slice(0, 200);
        throw new Error(`audio.cpp /v1/tasks/run 失敗 (HTTP ${res.status}): ${msg}`);
    }
    if (!json.audio) throw new Error('audio.cpp の結果に音声 (audio) がありませんでした');
    const wav = Buffer.from(String(json.audio).replace(/^data:[^,]*,/, ''), 'base64');
    if (wav.length === 0) throw new Error('audio.cpp の音声データが空でした');
    return { wav, sampleRate: json.sample_rate || 0, channels: json.channels || 0 };
}

/** 稼働確認。{ ok, models?: [id], error? } */
async function health(baseUrl, model) {
    try {
        const res = await fetch(url(baseUrl, '/health'), { signal: AbortSignal.timeout(5000) });
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        const info = await res.json().catch(() => ({}));
        const out = { ok: true, version: info.version || '', models: null };
        // モデル id が登録されているか (一覧が取れなければ確認しない)
        try {
            const mr = await fetch(url(baseUrl, '/v1/models'), { signal: AbortSignal.timeout(5000) });
            const mj = mr.ok ? await mr.json() : null;
            if (mj && Array.isArray(mj.data)) out.models = mj.data.map(m => m.id);
        } catch (e) {}
        return out;
    } catch (e) {
        return { ok: false, error: e.message };
    }
}

module.exports = { run, health };
