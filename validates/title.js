/**
 * 楽曲タイトル更新 (POST /api/songs  action: updateTitle) のバリデーション定義
 */
module.exports = {
    id: {
        type: 'int',
        required: true,
        messages: { required: 'IDが指定されていません' }
    },
    title: {
        type: 'string',
        required: false,
        maxLen: 100,
        default: '',
        messages: { maxLen: 'タイトルが長すぎます (最大 100 文字)' }
    }
};
