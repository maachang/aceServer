/**
 * タイトルの AI 生成 API
 * POST /api/titleAssist
 * body: { idea?, caption? }  (idea があればそれを、なければ caption を元に日本語のタイトルを作る)
 * 応答: { title, source }  (source: 'idea' | 'caption')
 *   → 画面側でタイトル欄に入れる (この API 自体は何も保存しない)
 */
exports.handler = async function() {
    const validate = $loadLib('validate.js');
    const schema = $loadLib('validates/titleAssist.js');
    const songAssist = $loadLib('songAssist.js');

    const checkResult = validate.check($request.body || {}, schema);
    if (!checkResult.valid) {
        $response.status(400);
        return { success: false, error: checkResult.errors[0].message, errors: checkResult.errors };
    }
    const d = checkResult.data;
    if (!(d.idea || '').trim() && !(d.caption || '').trim()) {
        $response.status(400);
        return { success: false, error: '作りたい曲のイメージか、キャプションを入力してください' };
    }

    try {
        return { success: true, ...(await songAssist.suggestTitle(d)) };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
