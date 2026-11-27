/**
 * 楽曲メモ更新 (POST /api/songs  action: updateMemo) のバリデーション定義
 */
module.exports = {
    id: {
        type: 'int',
        required: true,
        messages: { required: 'IDが指定されていません' }
    },
    memo: {
        type: 'string',
        required: false,
        maxLen: 1000,
        default: '',
        messages: { maxLen: 'メモが長すぎます (最大 1000 文字)' }
    }
};
