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
    },
    // 歌詞なし (BGM) として作る場合 true (任意)
    instrumental: { type: 'boolean', default: false },
    // ゲームBGM として作る場合 true (映画・ドラマ風を避ける)
    game: { type: 'boolean', default: false }
};
