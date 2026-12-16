/**
 * server設定 (音楽生成サーバの切り替え) の読み書き
 *   conf/aceServer.json (既定) / conf/aceServer.local.json (画面からの保存先。Git 管理外)
 *   $loadConf は local があれば local だけを読む (マージしない) ため、保存時は有効な設定全体に変更を重ねて書く。
 *
 *   engine: 'acestep' (既定。baseUrl = ace-server) / 'audiocpp' (audiocpp = { baseUrl, model, numInferenceSteps? })
 */
const fs = require('node:fs');
const path = require('node:path');

const ENGINES = ['acestep', 'audiocpp'];

/** 現在の設定 (画面表示用の形) */
function view(conf) {
    const ac = conf.audiocpp || {};
    return {
        engine: ENGINES.includes(conf.engine) ? conf.engine : 'acestep',
        acestepBaseUrl: conf.baseUrl || '',
        audiocppBaseUrl: ac.baseUrl || '',
        audiocppModel: ac.model || '',
        audiocppSteps: ac.numInferenceSteps || null
    };
}

/** 画面の入力を、有効な設定に重ねて conf/aceServer.local.json へ保存する */
function save(conf, input) {
    const next = Object.assign({}, conf);
    next.engine = input.engine;
    if (input.acestepBaseUrl) next.baseUrl = input.acestepBaseUrl;
    const ac = Object.assign({}, conf.audiocpp || {});
    ac.baseUrl = input.audiocppBaseUrl || '';
    ac.model = input.audiocppModel || '';
    if (input.audiocppSteps) ac.numInferenceSteps = input.audiocppSteps; else delete ac.numInferenceSteps;
    next.audiocpp = ac;
    const p = path.join(process.cwd(), 'conf', 'aceServer.local.json');
    fs.writeFileSync(p, JSON.stringify(next, null, 2), 'utf8');
    return view(next);
}

module.exports = { ENGINES, view, save };
