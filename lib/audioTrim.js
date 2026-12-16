/**
 * 生成した音声の、最初と最後の無音(ほとんど聞こえない小さい音)を切り取る (ffmpeg を使う)
 *   - ace-server は、曲の最初に静かな導入部を作ったり、最後に無音を残したりすることがあり、
 *     プロンプトでは確実に防げないため、保存する前に切り取る。
 *   - ffmpeg が無い・失敗した・切りすぎる場合は、元の音声をそのまま使う (生成は失敗させない)。
 *   - 設定 (conf/aceServer.json の trimSilence): { enabled: true, thresholdDb: -35, minKeepSec: 5, maxCutRatio: 0.25 }
 *   - maxCutRatio: 切る長さが全体のこの割合を超えるときは、切らずに元の音声を使う
 *   - thresholdDb: この音量(dB)以下が続く部分を無音とみなす (-35 は、ほとんど聞こえない小さい音)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

function run(args, timeoutMs) {
    return new Promise((resolve) => {
        let err = '';
        let p;
        try { p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { return resolve({ ok: false, err: e.message }); }
        const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, timeoutMs);
        p.stderr.on('data', d => { err += d.toString(); if (err.length > 20000) err = err.slice(-10000); });
        p.on('error', e => { clearTimeout(timer); resolve({ ok: false, err: e.message }); });
        p.on('close', code => { clearTimeout(timer); resolve({ ok: code === 0, err }); });
    });
}

/** 音声の長さ(秒)。取れなければ 0 */
async function durationOf(file) {
    return new Promise((resolve) => {
        let out = '';
        let p;
        try { p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return resolve(0); }
        p.stdout.on('data', d => { out += d.toString(); });
        p.on('error', () => resolve(0));
        p.on('close', () => resolve(parseFloat(out) || 0));
    });
}

/**
 * @param {Buffer} buf 音声データ
 * @param {string} format 'mp3' | 'wav'
 * @param {object} [opt] conf.trimSilence
 * @returns {Promise<{buf: Buffer, trimmed: boolean, headSec: number, tailSec: number}>}
 */
async function trimSilence(buf, format, opt) {
    const same = { buf, trimmed: false, headSec: 0, tailSec: 0 };
    const o = Object.assign({ enabled: true, thresholdDb: -35, minKeepSec: 5, maxCutRatio: 0.25 }, opt || {});
    if (!o.enabled) return same;
    const ext = format === 'wav' ? 'wav' : 'mp3';
    const tmp = path.join(os.tmpdir(), `aceTrim_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`);
    const inFile = tmp + '_in.' + ext;
    const outFile = tmp + '_out.' + ext;
    try {
        fs.writeFileSync(inFile, buf);
        const before = await durationOf(inFile);
        if (!before) return same;
        const th = `${o.thresholdDb}dB`;
        // 最初の無音を切る → 反転して、最後の無音を切る → 元に戻す。切り口は、短いフェードでなめらかにする
        const filter = [
            `silenceremove=start_periods=1:start_threshold=${th}:start_silence=0.05`,
            'areverse',
            `silenceremove=start_periods=1:start_threshold=${th}:start_silence=0.2`,
            'afade=t=in:d=0.3',
            'areverse',
            'afade=t=in:d=0.03'
        ].join(',');
        const codec = ext === 'mp3' ? ['-c:a', 'libmp3lame', '-b:a', '128k'] : [];
        const r = await run(['-y', '-hide_banner', '-nostats', '-i', inFile, '-af', filter, ...codec, outFile], 120000);
        if (!r.ok || !fs.existsSync(outFile)) { console.warn('[audioTrim] ffmpeg failed:', (r.err || '').split('\n').slice(-3).join(' ')); return same; }
        const after = await durationOf(outFile);
        // 切りすぎ (短すぎる・全体の25%以上) のときは、無音ではなく静かな曲だった可能性が高いので、元の音声を使う
        if (!after || after < o.minKeepSec || after < before * (1 - o.maxCutRatio)) return same;
        const cut = before - after;
        if (cut < 0.3) return same;   // ほとんど変わらないなら、再エンコードした音声は使わない
        return { buf: fs.readFileSync(outFile), trimmed: true, beforeSec: before, afterSec: after };
    } catch (e) {
        console.warn('[audioTrim] failed:', e.message);
        return same;
    } finally {
        try { fs.unlinkSync(inFile); } catch (e) {}
        try { fs.unlinkSync(outFile); } catch (e) {}
    }
}

/**
 * WAV を mp3 に変換する (audio.cpp は WAV で返すため。形式を acestep.cpp の曲 (mp3) にそろえる)
 *   ffmpeg が無い・失敗したときは変換せず WAV のまま返す (生成は失敗させない)。
 * @param {Buffer} wav
 * @returns {Promise<{buf: Buffer, format: 'mp3'|'wav'}>}
 */
async function wavToMp3(wav) {
    const tmp = path.join(os.tmpdir(), `aceMp3_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`);
    const inFile = tmp + '_in.wav';
    const outFile = tmp + '_out.mp3';
    try {
        fs.writeFileSync(inFile, wav);
        const r = await run(['-y', '-hide_banner', '-nostats', '-i', inFile, '-c:a', 'libmp3lame', '-b:a', '128k', outFile], 120000);
        if (!r.ok || !fs.existsSync(outFile)) { console.warn('[audioTrim] wav->mp3 failed:', (r.err || '').split('\n').slice(-3).join(' ')); return { buf: wav, format: 'wav' }; }
        const mp3 = fs.readFileSync(outFile);
        if (mp3.length === 0) return { buf: wav, format: 'wav' };
        return { buf: mp3, format: 'mp3' };
    } catch (e) {
        console.warn('[audioTrim] wav->mp3 failed:', e.message);
        return { buf: wav, format: 'wav' };
    } finally {
        try { fs.unlinkSync(inFile); } catch (e) {}
        try { fs.unlinkSync(outFile); } catch (e) {}
    }
}

module.exports = { trimSilence, wavToMp3 };
