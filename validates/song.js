/**
 * 楽曲生成リクエストのバリデーション定義
 */
module.exports = {
    caption: {
        type: 'string',
        required: true,
        minLen: 1,
        maxLen: 2000,
        messages: {
            required: 'キャプション(曲のスタイル説明)を入力してください',
            minLen: 'キャプションは1文字以上で入力してください'
        }
    },
    // 空文字: LLM が歌詞を生成 / "[Instrumental]": 歌詞なし(インスト)
    lyrics: {
        type: 'string',
        required: false,
        maxLen: 8000,
        default: ''
    },
    // 0: LLM が長さを決定 (LLM 出力は 10〜600 秒)
    duration: {
        type: 'float',
        required: false,
        range: [0, 600],
        default: 0
    },
    vocal_language: {
        type: 'string',
        required: false,
        maxLen: 10,
        default: ''
    },
    // AI アシストに入力した「作りたい曲のイメージ」(任意。一覧の見出し・編集時の復元に使う)
    idea: {
        type: 'string',
        required: false,
        maxLen: 2000,
        default: ''
    },
    // 曲のタイトル (任意)
    title: {
        type: 'string',
        required: false,
        maxLen: 100,
        default: '',
        messages: { maxLen: 'タイトルが長すぎます (最大 100 文字)' }
    },
    // -1: ランダム
    seed: {
        type: 'int',
        required: false,
        default: -1
    },
    // 「編集して作り直す」の元になった曲の ID (任意)
    parent_id: {
        type: 'int',
        required: false,
        default: null
    }
};
