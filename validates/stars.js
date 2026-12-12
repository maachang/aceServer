/**
 * 楽曲の星評価更新 (POST /api/songs  action: updateStars) のバリデーション定義
 * stars: 0=未評価 / 1〜5
 */
module.exports = {
    id: {
        type: 'int',
        required: true,
        messages: { required: 'IDが指定されていません' }
    },
    stars: {
        type: 'int',
        required: true,
        range: [0, 5],
        messages: { required: '星の数が指定されていません', range: '星は 0〜5 で指定してください' }
    }
};
