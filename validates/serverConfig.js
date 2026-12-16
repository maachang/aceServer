/**
 * server設定の保存・接続テスト (POST /api/serverConfig) のバリデーション定義
 * engine: 音楽生成サーバの種類 (acestep = acestep.cpp の ace-server / audiocpp = audio.cpp の audiocpp_server)
 */
module.exports = {
    engine: {
        type: 'string',
        required: true,
        enum: ['acestep', 'audiocpp'],
        messages: { required: '音楽生成サーバの種類を選んでください', enum: '音楽生成サーバの種類が正しくありません' }
    },
    acestepBaseUrl: {
        type: 'string',
        url: true,
        maxLen: 300,
        messages: { url: 'acestep.cpp の接続先は http:// か https:// で始まるアドレスにしてください' }
    },
    audiocppBaseUrl: {
        type: 'string',
        url: true,
        maxLen: 300,
        messages: { url: 'audio.cpp の接続先は http:// か https:// で始まるアドレスにしてください' }
    },
    audiocppModel: {
        type: 'string',
        maxLen: 100
    },
    audiocppSteps: {
        type: 'int',
        range: [1, 200],
        messages: { range: 'ステップ数は 1〜200 で指定してください' }
    }
};
