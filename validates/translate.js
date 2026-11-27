/**
 * キャプション翻訳 (POST /api/translate) のバリデーション定義
 */
module.exports = {
    text: {
        type: 'string',
        required: false,
        maxLen: 2000,
        default: '',
        messages: { maxLen: 'テキストが長すぎます (最大 2000 文字)' }
    }
};
