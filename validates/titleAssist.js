/**
 * タイトルの AI 生成 (POST /api/titleAssist) のバリデーション定義
 * idea と caption は、どちらか一方が入力されていればよい (ハンドラ側で確認)
 */
module.exports = {
    idea: {
        type: 'string',
        required: false,
        maxLen: 2000,
        default: '',
        messages: { maxLen: '作りたい曲のイメージが長すぎます (最大 2000 文字)' }
    },
    caption: {
        type: 'string',
        required: false,
        maxLen: 2000,
        default: '',
        messages: { maxLen: 'キャプションが長すぎます (最大 2000 文字)' }
    }
};
