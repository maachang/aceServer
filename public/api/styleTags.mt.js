/**
 * スタイル・楽器の AI 提案 API
 * POST /api/styleTags
 * body: { caption?, idea?, instrumental? }  (caption と idea のどちらかは必須)
 * 応答: { tags: [英語タグ...], explanation }
 *   → 画面側でプレビュー・確認してから、キャプションに追加する (この API 自体は何も保存しない)
 */
exports.handler = async function() {
    const validate = $loadLib('validate.js');
    const schema = $loadLib('validates/styleTags.js');
    const songAssist = $loadLib('songAssist.js');

    const checkResult = validate.check($request.body || {}, schema);
    if (!checkResult.valid) {
        $response.status(400);
        return { success: false, error: checkResult.errors[0].message, errors: checkResult.errors };
    }
    const d = checkResult.data;
    if (!(d.caption || '').trim() && !(d.idea || '').trim()) {
        $response.status(400);
        return { success: false, error: 'キャプションか、作りたい曲のイメージを入力してください' };
    }

    try {
        return { success: true, ...(await songAssist.suggestStyleTags(d)) };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
