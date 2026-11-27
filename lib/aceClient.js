/**
 * acestep.cpp (ace-server) API クライアント
 *
 * 接続先は conf/aceServer.json (運用者が管理する固定値。ユーザー入力 URL ではない)。
 * multipart/mixed のバイナリ応答を扱うため、http.js ではなく標準 fetch を利用する。
 *
 * 流れ: POST /lm (歌詞・メタ生成) → GET /job (ポーリング) → GET /job?result=1
 *       POST /synth (音声化)     → GET /job (ポーリング) → GET /job?result=1 (multipart/mixed)
 */

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/** 呼び出し元の signal(キャンセル)と、個別のタイムアウトを合わせた signal */
function withTimeout(signal, ms) {
    const t = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([signal, t]) : t;
}

function url(conf, p) {
    return String(conf.baseUrl).replace(/\/+$/, '') + p;
}

/** ジョブ投入。{ id } を返す */
async function startJob(conf, endpoint, requestBody, signal) {
    const res = await fetch(url(conf, endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: withTimeout(signal, 10000)   // ジョブの投入は即時に id が返る (処理自体は /job で待つ)
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!res.ok || !json || !json.id) {
        throw new Error(`ace-server ${endpoint} 失敗 (HTTP ${res.status}): ${(json && json.error) || text.slice(0, 200)}`);
    }
    return json.id;
}

/** ジョブ状態 (running / done / failed / cancelled) */
async function getStatus(conf, id, signal) {
    const res = await fetch(url(conf, '/job?id=' + encodeURIComponent(id)), { signal: withTimeout(signal, 5000) });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
        throw new Error(`ace-server ジョブ状態取得失敗 (HTTP ${res.status})`);
    }
    return json.status;
}

/** done になるまで待機 */
async function waitDone(conf, id, signal) {
    const timeoutMs = conf.timeoutMs || 600000;
    const interval = conf.pollIntervalMs || 1000;
    const start = Date.now();
    while (true) {
        if (signal && signal.aborted) throw new Error('キャンセルされました');
        // 進捗確認の一時的な失敗(通信エラー等)は無視して続ける。全体のタイムアウトまで待つ (sdServer と同じ)
        let status = null;
        try {
            status = await getStatus(conf, id, signal);
        } catch (e) {
            if (signal && signal.aborted) throw new Error('キャンセルされました');
        }
        if (status === 'done') return;
        if (status === 'failed') throw new Error('ace-server 側でジョブが失敗しました');
        if (status === 'cancelled') throw new Error('ace-server 側でジョブがキャンセルされました');
        if (Date.now() - start > timeoutMs) throw new Error('ace-server のジョブがタイムアウトしました');
        await sleep(interval);
    }
}

/** 結果取得 (Response をそのまま返す) */
async function getResult(conf, id, signal) {
    const res = await fetch(url(conf, '/job?id=' + encodeURIComponent(id) + '&result=1'), { signal });
    if (!res.ok) {
        throw new Error(`ace-server 結果取得失敗 (HTTP ${res.status})`);
    }
    return res;
}

/** ジョブキャンセル (失敗は無視) */
async function cancelJob(conf, id) {
    try {
        await fetch(url(conf, '/job?id=' + encodeURIComponent(id) + '&cancel=1'), { method: 'POST' });
    } catch (e) {}
}

/** 稼働確認 */
async function health(conf) {
    const res = await fetch(url(conf, '/health'), { signal: AbortSignal.timeout(5000) });
    return res.ok;
}

/**
 * multipart/mixed を分解して [{ headers: {小文字名: 値}, body: Buffer }] を返す
 */
function parseMultipart(buf, contentType) {
    const m = /boundary=("?)([^";]+)\1/i.exec(contentType || '');
    if (!m) throw new Error('multipart の boundary が見つかりません');
    const delim = Buffer.from('--' + m[2]);
    const parts = [];
    let pos = buf.indexOf(delim);
    while (pos !== -1) {
        let start = pos + delim.length;
        // 終端 (--)
        if (buf[start] === 0x2d && buf[start + 1] === 0x2d) break;
        // 境界直後の CRLF を読み飛ばす
        if (buf[start] === 0x0d && buf[start + 1] === 0x0a) start += 2;
        const next = buf.indexOf(delim, start);
        if (next === -1) break;
        // 次の境界直前の CRLF を除く
        let end = next;
        if (buf[end - 2] === 0x0d && buf[end - 1] === 0x0a) end -= 2;
        const part = buf.subarray(start, end);
        const sep = part.indexOf(Buffer.from('\r\n\r\n'));
        if (sep !== -1) {
            const headers = {};
            part.subarray(0, sep).toString('utf8').split('\r\n').forEach(line => {
                const i = line.indexOf(':');
                if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
            });
            parts.push({ headers, body: part.subarray(sep + 4) });
        }
        pos = next;
    }
    return parts;
}

module.exports = { startJob, getStatus, waitDone, getResult, cancelJob, health, parseMultipart };
