/**
 * 生成画面の「スタイル・楽器を選ぶ」アシスト用の選択肢
 * label: 画面表示(日本語) / tag: キャプションへ追加される英語タグ / (3番目) 説明: マウスを乗せたときに表示する日本語の説明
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
        ['ウクレレ', 'ukulele'], ['マンドリン', 'mandolin'], ['琴', 'koto'], ['オーケストラ編成', 'full orchestra'],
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

// 各チップの説明 (マウスを乗せたときに表示する。キー = 英語タグ)
const DESCRIPTIONS = {
    "j-pop": "日本のポップス。メロディが分かりやすく、明るく親しみやすい",
    "pop": "流行歌の定番。覚えやすいメロディとリズム",
    "rock": "ギターとドラムが中心の、力のある音",
    "ballad": "ゆっくりしたテンポで、感情を込めて聴かせる曲",
    "jazz": "おしゃれで大人っぽい、即興的な演奏",
    "classical": "クラシック音楽。格調高く、楽器の響きを大切にする",
    "edm": "クラブで流れるような、電子音中心のダンス音楽",
    "hip hop": "ビートとリズムが主役の、ラップ向けの音",
    "lo-fi": "あえて音を粗くした、落ち着く作業用BGM風",
    "ambient": "景色のように広がる、静かで主張しない音",
    "folk": "素朴で温かい、生楽器中心の音",
    "r&b": "なめらかでおしゃれな、ソウルフルなリズム",
    "cinematic": "映画のように、場面が浮かぶスケールの大きい音",
    "chiptune": "昔のゲーム機のような、ピコピコした電子音",
    "orchestral": "オーケストラによる、厚みのある演奏",
    "symphonic": "交響曲のように、壮大で本格的なクラシック調",
    "chamber music": "少人数の弦楽器などによる、上品で親密な演奏",
    "film score": "映画の劇伴のような、場面を盛り上げる音楽",
    "big band": "管楽器が多数入る、華やかなジャズの大編成",
    "bossa nova": "ブラジル発祥の、軽やかでおしゃれなリズム",
    "blues": "哀愁のある、渋くて深みのある音",
    "funk": "ベースが跳ねる、ノリのよい踊れるリズム",
    "reggae": "ゆったり跳ねる、南国風のリズム",
    "country": "アメリカの田舎風。ギターやバンジョーが入る素朴な音",
    "metal": "歪んだギターと激しいドラムの、重くて速い音",
    "celtic": "アイルランドなどの民謡風。フィドルやフルートが入る",
    "japanese traditional": "和楽器を使った、日本らしい響き",
    "brass band": "トランペットなどの金管楽器が中心の、にぎやかな合奏",
    "upbeat": "明るく元気で、前向きな雰囲気",
    "calm": "落ち着いた、穏やかな雰囲気",
    "melancholic": "切なく、物悲しい雰囲気",
    "emotional": "心を動かされるような、感動的な雰囲気",
    "energetic": "力強くて、勢いのある雰囲気",
    "epic": "スケールが大きく、壮大な雰囲気",
    "relaxing": "リラックスできる、癒しの雰囲気",
    "dark": "暗く、不穏で緊張感のある雰囲気",
    "nostalgic": "懐かしさを感じる雰囲気",
    "dreamy": "夢の中のような、ふわふわした雰囲気",
    "piano": "ピアノ",
    "acoustic guitar": "アコースティックギター（生音のギター）",
    "electric guitar": "エレキギター（電気で増幅するギター）",
    "bass": "ベース（低音で曲を支える）",
    "drums": "ドラム",
    "strings": "弦楽器の合奏（バイオリンなど）",
    "violin": "バイオリン",
    "cello": "チェロ（深みのある低めの弦楽器）",
    "saxophone": "サックス",
    "trumpet": "トランペット",
    "flute": "フルート",
    "synthesizer": "シンセサイザー（電子音）",
    "organ": "オルガン",
    "percussion": "打楽器（タンバリンやシェイカーなど）",
    "harp": "ハープ",
    "taiko drums": "和太鼓",
    "shakuhachi": "尺八（日本の竹の笛）",
    "shamisen": "三味線",
    "brass section": "金管楽器の合奏（トランペット、ホルンなど）",
    "woodwinds": "木管楽器の合奏（フルート、クラリネットなど）",
    "french horn": "ホルン（やわらかく豊かな金管楽器）",
    "oboe": "オーボエ（素朴で哀愁のある木管楽器）",
    "clarinet": "クラリネット",
    "double bass": "コントラバス（大きな弦楽器の低音）",
    "timpani": "ティンパニ（オーケストラの大きな太鼓）",
    "marimba": "マリンバ（木の鍵盤を叩く楽器）",
    "accordion": "アコーディオン",
    "ukulele": "ウクレレ",
    "mandolin": "マンドリン（小さな弦楽器。きらきらした粒立ちの音）",
    "koto": "琴",
    "full orchestra": "オーケストラの全員が演奏する、大編成",
    "vibraphone": "ビブラフォン（金属の鍵盤の、きらめくような音）",
    "flute solo": "フルートが主役になるソロ演奏",
    "music box": "オルゴール",
    "electric piano": "エレクトリックピアノ（やわらかく温かい電気ピアノ）",
    "glockenspiel": "グロッケンシュピール（鉄琴。きらきらした高い音）",
    "airy reverb": "空気のように広がる、やわらかい残響",
    "distant reverb": "遠くで鳴っているように聞こえる残響",
    "tape saturation": "古いテープのような、少し歪んだ温かい質感",
    "vinyl crackle": "レコードのパチパチというノイズ",
    "warm pad": "温かく、持続する背景の音",
    "rain ambience": "雨の音を背景に入れる",
    "nature sounds": "鳥の声や風など、自然の音を背景に入れる",
    "clean production": "音がすっきりして、きれいに整った仕上がり",
    "arpeggios": "和音を1音ずつ順に弾く、流れるような演奏",
    "soft chords": "やわらかく鳴る和音",
    "driving bassline": "曲を前に押し出す、力強いベースの動き",
    "bright synth lead": "明るくよく通る、シンセのメロディ",
    "catchy hook": "一度聴いたら覚える、印象的なフレーズ",
    "minimal arrangement": "音数を絞った、シンプルな構成",
    "lush and layered": "音が何層にも重なった、豊かで厚みのある響き",
    "female vocal": "女性の歌声",
    "male vocal": "男性の歌声",
    "choir": "合唱（大勢で歌う）",
    "vocal harmony": "複数の声で重ねる、ハーモニー",
    "slow tempo": "遅いテンポ",
    "mid-tempo": "ふつうのテンポ",
    "fast tempo": "速いテンポ"
};
GROUPS.forEach(g => { g.items = g.items.map(([label, tag]) => [label, tag, DESCRIPTIONS[tag] || '']); });

// ブラウザ(window)と、サーバ側(lib/songAssist.js が AI の提案を選択肢の中に限るために require)の両方から使う
root.STYLE_TAG_GROUPS = GROUPS;
if (typeof module !== 'undefined' && module.exports) module.exports = GROUPS;
})(typeof window !== 'undefined' ? window : globalThis);
