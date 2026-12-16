/**
 * server設定 API (音楽生成サーバの切り替え)
 * GET  /api/serverConfig                    : 現在の設定
 * POST /api/serverConfig {action:"save"}    : 設定の保存 (すぐ有効。再起動不要)
 * POST /api/serverConfig {action:"test"}    : 接続テスト (保存しない。入力された接続先を GET /health で確認)
 * 生成中は保存できない (409)。
 */
exports.handler = async function() {
    const validate = $loadLib('validate.js');
    const schema = $loadLib('validates/serverConfig.js');
    const serverConf = $loadLib('serverConf.js');
    const aceClient = $loadLib('aceClient.js');
    const audiocppClient = $loadLib('audiocppClient.js');
    const conf = $loadConf('aceServer') || {};

    if ($request.method === 'GET') {
        return { success: true, data: serverConf.view(conf) };
    }
    if ($request.method !== 'POST') {
        $response.status(405);
        return { success: false, error: 'Method Not Allowed' };
    }

    let body = $request.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const action = $request.getQuery('action', '') || body.action || '';

    // 空欄は未入力として扱う (接続先の形式チェックに掛けない)
    body = Object.assign({}, body);
    for (const k of Object.keys(body)) { if (body[k] === '' || body[k] === null) delete body[k]; }

    const checkResult = validate.check(body, schema);
    if (!checkResult.valid) {
        $response.status(400);
        return { success: false, errors: checkResult.errors };
    }
    const input = checkResult.data;

    if (action === 'test') {
        if (input.engine === 'audiocpp') {
            if (!input.audiocppBaseUrl) { $response.status(400); return { success: false, error: 'audio.cpp の接続先を入力してください' }; }
            const r = await audiocppClient.health(input.audiocppBaseUrl, input.audiocppModel);
            if (!r.ok) { $response.status(400); return { success: false, error: `audio.cpp に接続できません: ${r.error}` }; }
            let message = 'audio.cpp に接続できました';
            if (r.models && input.audiocppModel && !r.models.includes(input.audiocppModel)) {
                message += `。ただし、モデル id「${input.audiocppModel}」はサーバに登録されていません (登録済み: ${r.models.join(', ') || 'なし'})`;
            } else if (r.models && !input.audiocppModel) {
                message += `。モデル id を入力してください (登録済み: ${r.models.join(', ') || 'なし'})`;
            }
            return { success: true, message, models: r.models };
        }
        if (!input.acestepBaseUrl) { $response.status(400); return { success: false, error: 'acestep.cpp の接続先を入力してください' }; }
        let ok = false;
        try { ok = await aceClient.health({ baseUrl: input.acestepBaseUrl }); } catch (e) {}
        if (!ok) { $response.status(400); return { success: false, error: 'acestep.cpp (ace-server) に接続できません' }; }
        return { success: true, message: 'acestep.cpp (ace-server) に接続できました' };
    }

    if (action === 'save') {
        for (const t of (global.__aceTasks || new Map()).values()) {
            if (t.status === 'running') {
                $response.status(409);
                return { success: false, error: '楽曲を生成中のため、設定を変更できません。完了後に保存してください' };
            }
        }
        if (input.engine === 'audiocpp' && (!input.audiocppBaseUrl || !input.audiocppModel)) {
            $response.status(400);
            return { success: false, error: 'audio.cpp を使うには、接続先とモデル id の両方が必要です' };
        }
        if (input.engine === 'acestep' && !input.acestepBaseUrl && !conf.baseUrl) {
            $response.status(400);
            return { success: false, error: 'acestep.cpp の接続先を入力してください' };
        }
        const data = serverConf.save(conf, input);
        return { success: true, data, message: '設定を保存しました' };
    }

    $response.status(400);
    return { success: false, error: 'action が正しくありません' };
};
