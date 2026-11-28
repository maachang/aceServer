/**
 * 楽曲設定アシスト API
 * POST /api/assist
 * body: { idea: "日本語で作りたい曲のイメージ", instrumental?: true (歌詞なし=BGM として作る), game?: true (ゲームBGM として作る) }
 * 応答: { caption(英語), lyrics, duration, vocal_language, explanation }
 *   → 画面側でプレビュー・編集してから /api/generate に渡す (この API 自体は生成しない)
 */
exports.handler = async function() {
    const validate = $loadLib('validate.js');
    const assistSchema = $loadLib('validates/assist.js');
    const songAssist = $loadLib('songAssist.js');

    const checkResult = validate.check($request.body || {}, assistSchema);
    if (!checkResult.valid) {
        $response.status(400);
        return { success: false, error: checkResult.errors[0].message, errors: checkResult.errors };
    }

    try {
        return { success: true, ...(await songAssist.assistSong(checkResult.data.idea, { instrumental: !!checkResult.data.instrumental, game: !!checkResult.data.game })) };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
