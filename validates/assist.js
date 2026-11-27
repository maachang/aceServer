/**
 * 楽曲アシスト (POST /api/assist) のバリデーション定義
 */
module.exports = {
    idea: {
        type: 'string',
        required: true,
        minLen: 1,
        maxLen: 2000,
        messages: {
            required: '作りたい曲のイメージを入力してください',
            minLen: '作りたい曲のイメージを入力してください',
            maxLen: 'テキストが長すぎます (最大 2000 文字)'
        }
    }
};
