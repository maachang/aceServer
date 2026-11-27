/**
 * 楽曲削除 API
 * POST /api/delete
 * body: { id: 123 }                 : 1つの版だけ削除
 * body: { id: 123, scope: "music" }  : 123 が属する音楽を全ての版ごと削除 → { count }
 */
exports.handler = async function() {
    const songModel = $loadLib('songModel.js');
    const body = $request.body || {};
    const id = parseInt(body.id || $request.getQuery('id', '0'), 10);

    if (!id) {
        $response.status(400);
        return { success: false, error: 'IDが指定されていません' };
    }

    try {
        if (body.scope === 'music') {
            const count = songModel.deleteMusic(id);
            if (!count) {
                $response.status(404);
                return { success: false, error: '楽曲が見つかりませんでした' };
            }
            return { success: true, count, message: `削除しました (${count} 件)` };
        }
        const r = songModel.delete(id);
        if (r === 'root_has_versions') {
            $response.status(400);
            return { success: false, error: '最初の曲は、編集して作った履歴があるため単独では削除できません。一覧から音楽ごと削除してください' };
        }
        if (!r) {
            $response.status(404);
            return { success: false, error: '楽曲が見つかりませんでした' };
        }
        return { success: true, message: '削除しました' };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
