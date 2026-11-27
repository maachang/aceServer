/**
 * 生成画面の「スタイル・楽器を選ぶ」アシスト用の選択肢
 * label: 画面表示(日本語) / tag: キャプションへ追加される英語タグ
 */
(function (root) {
const GROUPS = [
    { name: 'ジャンル', items: [
        ['J-POP', 'j-pop'], ['ポップ', 'pop'], ['ロック', 'rock'], ['バラード', 'ballad'], ['ジャズ', 'jazz'],
        ['クラシック', 'classical'], ['EDM', 'edm'], ['ヒップホップ', 'hip hop'], ['ローファイ', 'lo-fi'],
        ['アンビエント', 'ambient'], ['フォーク', 'folk'], ['R&B', 'r&b'], ['シネマティック', 'cinematic'], ['ゲーム音楽', 'chiptune'],
        ['オーケストラ', 'orchestral'], ['交響曲', 'symphonic'], ['室内楽', 'chamber music'], ['映画音楽', 'film score'],
        ['ビッグバンド', 'big band'], ['ボサノバ', 'bossa nova'], ['ブルース', 'blues'], ['ファンク', 'funk'], ['レゲエ', 'reggae'],
        ['カントリー', 'country'], ['メタル', 'metal'], ['ケルト', 'celtic'], ['和風', 'japanese traditional'], ['ブラスバンド', 'brass band']
    ] },
    { name: '雰囲気', items: [
        ['明るい', 'upbeat'], ['穏やか', 'calm'], ['切ない', 'melancholic'], ['感動的', 'emotional'], ['力強い', 'energetic'],
        ['壮大', 'epic'], ['癒し', 'relaxing'], ['ダーク', 'dark'], ['ノスタルジック', 'nostalgic'], ['ドリーミー', 'dreamy']
    ] },
    { name: '楽器', items: [
        ['ピアノ', 'piano'], ['アコースティックギター', 'acoustic guitar'], ['エレキギター', 'electric guitar'], ['ベース', 'bass'],
        ['ドラム', 'drums'], ['ストリングス', 'strings'], ['バイオリン', 'violin'], ['チェロ', 'cello'], ['サックス', 'saxophone'],
        ['トランペット', 'trumpet'], ['フルート', 'flute'], ['シンセサイザー', 'synthesizer'], ['オルガン', 'organ'],
        ['パーカッション', 'percussion'], ['ハープ', 'harp'], ['和太鼓', 'taiko drums'], ['尺八', 'shakuhachi'], ['三味線', 'shamisen'],
        ['金管楽器', 'brass section'], ['木管楽器', 'woodwinds'], ['ホルン', 'french horn'], ['オーボエ', 'oboe'], ['クラリネット', 'clarinet'],
        ['コントラバス', 'double bass'], ['ティンパニ', 'timpani'], ['マリンバ', 'marimba'], ['アコーディオン', 'accordion'],
        ['ウクレレ', 'ukulele'], ['琴', 'koto'], ['オーケストラ編成', 'full orchestra'],
        ['ビブラフォン', 'vibraphone'], ['フルートのソロ', 'flute solo'], ['オルゴール', 'music box'],
        ['エレクトリックピアノ', 'electric piano'], ['グロッケンシュピール', 'glockenspiel']
    ] },
    { name: 'サウンド・質感', items: [
        ['広がりのある残響', 'airy reverb'], ['遠くの残響', 'distant reverb'], ['テープの質感', 'tape saturation'],
        ['レコードのノイズ', 'vinyl crackle'], ['温かいパッド', 'warm pad'], ['雨の環境音', 'rain ambience'],
        ['自然の環境音', 'nature sounds'], ['クリーンな音作り', 'clean production'], ['アルペジオ', 'arpeggios'],
        ['ソフトなコード', 'soft chords'], ['力強いベースライン', 'driving bassline'], ['ブライトなシンセリード', 'bright synth lead'],
        ['キャッチーなフック', 'catchy hook'], ['シンプルな構成', 'minimal arrangement'], ['重厚で厚みのある音', 'lush and layered']
    ] },
    { name: 'ボーカル', items: [
        ['女性ボーカル', 'female vocal'], ['男性ボーカル', 'male vocal'], ['コーラス', 'choir'], ['ハーモニー', 'vocal harmony']
    ] },
    { name: 'テンポ', items: [
        ['スロー', 'slow tempo'], ['ミディアム', 'mid-tempo'], ['アップテンポ', 'fast tempo']
    ] }
];

// ブラウザ(window)と、サーバ側(lib/songAssist.js が AI の提案を選択肢の中に限るために require)の両方から使う
root.STYLE_TAG_GROUPS = GROUPS;
if (typeof module !== 'undefined' && module.exports) module.exports = GROUPS;
})(typeof window !== 'undefined' ? window : globalThis);
