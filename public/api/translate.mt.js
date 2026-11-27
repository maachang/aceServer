/**
 * キャプション翻訳 API (日本語 → ACE-Step 向け英語キャプション)
 * POST /api/translate
 * body: { text: "日本語のスタイル説明" }
 */
exports.handler = async function() {
    const validate = $loadLib('validate.js');
    const translateSchema = $loadLib('validates/translate.js');
    const songAssist = $loadLib('songAssist.js');
    const llm = $loadLib('llm.js');

    const checkResult = validate.check($request.body || {}, translateSchema);
    if (!checkResult.valid) {
        $response.status(400);
        return { success: false, error: checkResult.errors[0].message, errors: checkResult.errors };
    }
    const text = checkResult.data.text || '';

    if (!text.trim()) {
        return { success: true, originalText: '', translatedText: '', hasJapanese: false, changed: false };
    }

    try {
        const r = await songAssist.translateCaption(text);
        return {
            success: true,
            originalText: text,
            translatedText: r.text,
            hasJapanese: llm.containsJapanese(text),
            changed: r.changed
        };
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
