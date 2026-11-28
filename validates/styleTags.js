/**
 * スタイル・楽器の AI 提案 (POST /api/styleTags) のバリデーション定義
 * caption と idea は、どちらか一方が入力されていればよい (ハンドラ側で確認)
 */
module.exports = {
    caption: {
        type: 'string',
        required: false,
        maxLen: 2000,
        default: '',
        messages: { maxLen: 'キャプションが長すぎます (最大 2000 文字)' }
    },
    idea: {
        type: 'string',
        required: false,
        maxLen: 2000,
        default: '',
        messages: { maxLen: '作りたい曲のイメージが長すぎます (最大 2000 文字)' }
    },
    // 歌詞なし(インスト)のとき true: ボーカル関連のタグを提案しない
    instrumental: {
        type: 'boolean',
        required: false,
        default: false
    },
    // ゲームBGM として作る場合 true (映画・ドラマ風を避ける)
    game: { type: 'boolean', default: false }
};
