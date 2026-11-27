/**
 * 楽曲一覧取得 API
 * GET /api/songs
 * query: keyword, limit(最大120), offset
 */
exports.handler = async function() {
    const songModel = $loadLib('songModel.js');

    const keyword = $request.getQuery('keyword', '');
    const limit = Math.min(Math.max(parseInt($request.getQuery('limit', '20'), 10) || 20, 1), 120);
    const offset = Math.max(parseInt($request.getQuery('offset', '0'), 10) || 0, 0);

    try {
        return { success: true, ...songModel.find({ keyword, limit, offset }) };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
