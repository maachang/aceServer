/**
 * 生成結果の見直し提案 API
 * POST /api/review
 * body: { id: 123 }
 * 応答: { advice(日本語の改善ポイント), suggested_caption(英語の修正案) }
 */
exports.handler = async function() {
    const songAssist = $loadLib('songAssist.js');
    const songModel = $loadLib('songModel.js');
    const body = $request.body || {};
    const id = parseInt(body.id, 10);

    if (!id) {
        $response.status(400);
        return { success: false, error: 'IDが指定されていません' };
    }

    try {
        const song = songModel.getById(id);
        if (!song) {
            $response.status(404);
            return { success: false, error: '楽曲が見つかりません' };
        }
        return { success: true, ...(await songAssist.reviewSong(song)) };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
