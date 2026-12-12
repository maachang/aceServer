/**
 * 楽曲一覧・単一取得・メモ更新 API
 * GET  /api/songs                    : 一覧 (query: keyword, limit(最大120), offset)
 * GET  /api/songs?id=123             : 単一取得 → { data }
 * GET  /api/songs?music=123          : 123 が属する音楽の全ての版(古い順) → { root_id, items }
 *   ※ 一覧(上の GET /api/songs)は「1つの音楽につき1件」(編集版は含めない)
 * POST /api/songs  { action: "updateMemo", id, memo } : メモ更新 → { data }
 * POST /api/songs  { action: "updateStars", id, stars(0〜5) } : 星評価更新 → { data }
 * POST /api/songs  { action: "updateTitle", id, title } : タイトル更新 → { data }
 */
exports.handler = async function() {
    const songModel = $loadLib('songModel.js');

    try {
        // POST: メモ・タイトル更新
        if ($request.method === 'POST') {
            const validate = $loadLib('validate.js');
            const memoSchema = $loadLib('validates/memo.js');
            let body = $request.body || {};
            if (typeof body === 'string') {
                try { body = JSON.parse(body); } catch (e) { body = {}; }
            }
            if (body.action === 'updateTitle') {
                const titleSchema = $loadLib('validates/title.js');
                const tr = validate.check(body, titleSchema);
                if (!tr.valid) {
                    $response.status(400);
                    return { success: false, error: tr.errors[0].message, errors: tr.errors };
                }
                const t = songModel.updateTitle(tr.data.id, tr.data.title.trim());
                if (!t) {
                    $response.status(404);
                    return { success: false, error: '楽曲が見つかりません' };
                }
                return { success: true, data: t, message: 'タイトルを保存しました' };
            }
            if (body.action === 'updateStars') {
                const starsSchema = $loadLib('validates/stars.js');
                const sr = validate.check(body, starsSchema);
                if (!sr.valid) {
                    $response.status(400);
                    return { success: false, error: sr.errors[0].message, errors: sr.errors };
                }
                const st = songModel.updateStars(sr.data.id, sr.data.stars);
                if (!st) {
                    $response.status(404);
                    return { success: false, error: '楽曲が見つかりません' };
                }
                return { success: true, data: st, message: '星を保存しました' };
            }
            if (body.action !== 'updateMemo') {
                $response.status(400);
                return { success: false, error: '不明なアクションです' };
            }
            const checkResult = validate.check(body, memoSchema);
            if (!checkResult.valid) {
                $response.status(400);
                return { success: false, error: checkResult.errors[0].message, errors: checkResult.errors };
            }
            const updated = songModel.updateMemo(checkResult.data.id, checkResult.data.memo.trim());
            if (!updated) {
                $response.status(404);
                return { success: false, error: '楽曲が見つかりません' };
            }
            return { success: true, data: updated, message: 'メモを保存しました' };
        }

        // GET: ある音楽の全ての版 (?music=N : N は属する曲のどれでもよい)
        const musicId = parseInt($request.getQuery('music', '0'), 10);
        if (musicId) {
            const items = songModel.versionsOf(musicId);
            if (items.length === 0) {
                $response.status(404);
                return { success: false, error: '楽曲が見つかりません' };
            }
            return { success: true, root_id: items[0].id, items };
        }

        // GET: 単一取得
        const id = parseInt($request.getQuery('id', '0'), 10);
        if (id) {
            const item = songModel.getById(id);
            if (!item) {
                $response.status(404);
                return { success: false, error: '楽曲が見つかりません' };
            }
            return { success: true, data: item };
        }

        // GET: 一覧
        const keyword = $request.getQuery('keyword', '');
        const limit = Math.min(Math.max(parseInt($request.getQuery('limit', '20'), 10) || 20, 1), 120);
        const offset = Math.max(parseInt($request.getQuery('offset', '0'), 10) || 0, 0);
        return { success: true, ...songModel.find({ keyword, limit, offset }) };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
