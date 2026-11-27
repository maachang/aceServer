/**
 * 楽曲削除 API
 * POST /api/delete
 * body: { id: 123 }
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
        if (!songModel.delete(id)) {
            $response.status(404);
            return { success: false, error: '楽曲が見つかりませんでした' };
        }
        return { success: true, message: '削除しました' };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
