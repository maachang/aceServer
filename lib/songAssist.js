
/**
 * 楽曲生成アシスト (llm.js の runChatCompletion を利用)
 *
 *  - translateCaption : 日本語のスタイル説明 → ACE-Step 向け英語キャプション
 *  - assistSong       : 日本語のやりたいこと → キャプション(英)・歌詞・長さ・歌唱言語・インストの提案
 *  - reviewSong       : 生成済みの曲の見直し → 改善アドバイスと修正キャプション案
 *
 * 歌詞は翻訳せず、歌唱言語(vocal_language)で書かれたものを扱う。
 */
const llm = require('./llm.js');

// ゲームBGM のとき、スタイル提案から除く映画寄りのタグ
const FILM_LIKE_TAGS = ['cinematic', 'film score', 'epic', 'emotional', 'symphonic', 'orchestral', 'full orchestra', 'chamber music'];

// 画面の選択肢 (validates/song.js の vocal_language と同じ)
const VOCAL_LANGUAGES = ['', 'ja', 'en', 'zh', 'ko'];
const DURATION_MIN = 10;
const DURATION_MAX = 600;

/**
 * LLM の応答から JSON オブジェクトを取り出す (```json フェンスや前後の文章を許容)
 */
function extractJson(text) {
    if (!text || typeof text !== 'string') return null;
    const cleaned = text.replace(/```(?:json)?/gi, '');
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
        return JSON.parse(cleaned.slice(start, end + 1));
    } catch (e) {
        return null;
    }
}

function str(v, max) {
    // LLM が文字列ではなく配列で返す場合がある (行ごとの配列)。改行で連結して文字列にする
    if (Array.isArray(v)) {
        v = v.filter(x => typeof x === 'string' && x.trim() !== '').join('\n');
    }
    return (typeof v === 'string' ? v.trim() : '').slice(0, max);
}

/** 箇条書き用: 各行の先頭が「・」でなければ付ける (配列・文字列どちらでも可) */
function bullets(v, max) {
    const lines = str(v, max).split('\n').map(l => l.trim()).filter(l => l !== '');
    return lines.map(l => /^[・\-*•]/.test(l) ? l.replace(/^[\-*•]\s*/, '・') : '・' + l).join('\n');
}

/** 長さ: 数値でなければ 0 (自動)、範囲外は 10〜600 に丸める */
function normalizeDuration(v) {
    const n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.min(Math.max(Math.round(n), DURATION_MIN), DURATION_MAX);
}

const CAPTION_RULES = `A caption for ACE-Step (text-to-music) is a concise English description of the music:
genre, instruments, mood, tempo feel, vocal type (e.g. "female vocal", "male vocal", "instrumental"), and production style.
Write it as one or two sentences or comma-separated descriptors. Do NOT include lyrics in the caption.
Describe ONE steady state of the music. Do NOT describe changes over time: avoid words such as "begins", "starts with", "then", "gradually", "builds", "evolves", "finally", "ends with", "fades". Instead use steady wording such as "continuous and consistent energy throughout", "steady dynamics".`;

/**
 * Qwen4 向けの追加指示 (LLM設定の外部サーバーで「Qwen4 向け」を選んだときだけ、各プロンプトの末尾に足す)
 *   実機 (Qwen4-35B-A3B・考えごと無し) で、日本語の文に中国語 (的・词 など) や英語が混ざる、
 *   タイトルに崩れた言葉が出る、という出力の癖が出たため、日本語を書く項目に厳しい指示を足す。
 *   従来 (Qwen3.6 向け・ローカル・OpenAI) のプロンプトは変えない。
 */
const QWEN4_JA_RULES = `
- (Language rule, overrides any earlier instruction about the language of "explanation" / "advice") Write "explanation" and "advice" in plain English, NOT in Japanese. Never translate or paraphrase the lyrics into English: lyrics stay in the vocal_language.
- Lyrics for vocal_language "ja" MUST be natural Japanese written in kanji / hiragana / katakana as used in Japan. NEVER write Japanese lyrics in romaji (Latin letters) and never add English lines. NEVER mix in Chinese: do not use any simplified-Chinese character (wrong -> right: 空间→空間, 简单→簡単, 轻→軽, 词→詞, 们→たち, 这→この, 为→ため, 时→時, 现→現, 间→間) and do not use Chinese words.
- Do not put underscores, asterisks or markers like _Flute_ inside the lyrics. Use only real, common Japanese words; do not invent or garble words. Before answering, re-read the lyrics once and fix any of the above.`;
const QWEN4_TITLE_RULES = `
Strict output format: reply with exactly ONE line containing only the title. No markdown (no asterisks), no quotes, no alternatives, no parentheses, no notes. The title must be a natural phrase made of real Japanese words (a noun phrase or a short sentence that sounds like an actual song title), and it must express the mood or scene of the description.
Never include Chinese words or simplified characters (e.g. write 記憶 not 记忆, 夢 not 梦).`;
/**
 * Qwen4 向け: 日本語の文の崩れ (日本語で使わない中国語の字、崩れた記号、ローマ字の歌詞) を見つける
 *   日本でも使う字 (会・来・声・点・将・与 など) は含めない。見つけたものを文字列の配列で返す (無ければ空)
 */
const CN_ONLY_CHARS = new Set('们这为说话时从对还见开关发现问题经过动种样头长间边词个实应让无马鸟轻简单终类阳听场风语读书东乐优显爱觉'.split(''));
function jaIssues(text, j) {
    const out = [];
    const t = typeof text === 'string' ? text : '';
    const cn = [...new Set([...t].filter(c => CN_ONLY_CHARS.has(c)))];
    if (cn.length) out.push(`Chinese-only characters: ${cn.join(' ')}`);
    // 日本語に混ざったハングル・キリル文字・タイ文字、日本語では使わない中国語の語 (字は日本語にもあるため字では見つけられないもの)
    const other = t.match(/[\uAC00-\uD7AF\u0400-\u04FF\u0E00-\u0E7F]+/g);
    if (other) out.push(`characters of another language (not Japanese): ${[...new Set(other)].join(' ')}`);
    const cnWords = ['慢拍', '慢速'].filter(w => t.includes(w));
    if (cnWords.length) out.push(`Chinese words that are not Japanese: ${cnWords.join(' ')}`);
    if (/_[A-Za-z]+_|\*[A-Za-z]+\*|\bthemes\b/.test(t)) out.push('stray markers or English words (such as _Flute_ or themes) inside Japanese text');
    // 歌唱言語が日本語の歌詞が、ローマ字 (日本語の文字を含まない行が半分以上) になっていないか
    if (j && String(j.vocal_language || '').toLowerCase() === 'ja' && typeof j.lyrics === 'string') {
        const lines = j.lyrics.split('\n').map(l => l.trim()).filter(l => l && !/^\[.*\]$/.test(l));
        if (lines.length && lines.filter(l => !/[ぁ-んァ-ヶ一-龠]/.test(l)).length > lines.length / 2) out.push('the Japanese lyrics are written in romaji/Latin letters instead of Japanese script');
    }
    return out;
}
/** 検出の対象: JSON のときは歌詞だけ (説明・助言は英語にするため)。JSON でなければ (タイトル) 全体 */
function checkText(reply) {
    const j = extractJson(reply);
    return j ? (typeof j.lyrics === 'string' ? j.lyrics : '') : reply;
}
/** 検出と書き直しの回数 (テスト用) */
const _stats = { checked: 0, retried: 0, retryRejected: 0 };
/**
 * LLM を呼ぶ。Qwen4 向けのときだけ、日本語の崩れを検出したら指摘をつけて 1 回だけ書き直しを頼み、書き直した答えを使う。
 * (書き直しでも直らなければ、書き直した答えをそのまま使う。失敗にはしない)
 * @param {string} fixTarget 書き直しを頼むときの、出力形式の説明
 */
async function chatChecked(messages, options, fixTarget) {
    const reply = await llm.runChatCompletion(messages, options);
    if (!qwen4()) return reply;
    _stats.checked++;
    const issues = jaIssues(checkText(reply), extractJson(reply));
    if (!issues.length) return reply;
    _stats.retried++;
    const retry = await llm.runChatCompletion([
        ...messages,
        { role: 'assistant', content: reply },
        { role: 'user', content: `Your answer has problems in its Japanese text (lyrics/title): ${issues.join('; ')}.\nRewrite the whole answer ${fixTarget}, replacing those with natural Japanese (kanji/hiragana/katakana as used in Japan; lyrics in Japanese script, never romaji). Keep explanation/advice in English. Output only the corrected answer.` }
    ], options);
    // 元の答えが JSON だったのに、書き直しが JSON として読めない・まだ崩れているときは、元の答えを使う (書き直しで悪化させない)
    if (!retry || !retry.trim()) return reply;
    const j = extractJson(reply);
    const jr = extractJson(retry);
    if (j && !jr) { _stats.retryRejected++; return reply; }
    if (jaIssues(checkText(retry), jr).length > issues.length) { _stats.retryRejected++; return reply; }
    return retry;
}

function qwen4() { return llm.getPromptProfile() === 'qwen4'; }
/** Qwen4 向けのとき、system プロンプトの末尾に追加指示を足す */
function withQwen4(system, extra) { return qwen4() ? system + extra : system; }
/** Qwen4 向け: user メッセージの末尾にも、日本語についての念押しを足す */
const QWEN4_USER_REMINDER = '\n\n(Note: write explanation/advice in English. Keep lyrics in the vocal language; Japanese lyrics in kanji/hiragana/katakana only, no Chinese, no romaji)';
function userTail() { return qwen4() ? QWEN4_USER_REMINDER : ''; }

module.exports = {
    VOCAL_LANGUAGES,

    /**
     * 日本語キャプション → 英語キャプション
     * 日本語を含まなければそのまま返す。失敗時は原文を返す (呼び出し側で changed を見て判断)
     */
    async translateCaption(text) {
        if (!text || !text.trim()) return { text: '', changed: false };
        if (!llm.containsJapanese(text)) return { text: text.trim(), changed: false };

        const messages = [
            { role: 'system', content: `You translate Japanese music descriptions into English captions for ACE-Step.\n${CAPTION_RULES}\nBe faithful to the input. Do not invent genres, instruments or moods that were not implied.\nOutput ONLY the English caption, with no quotes or explanations.` },
            { role: 'user', content: text.trim() }
        ];
        const reply = await llm.runChatCompletion(messages, { max_tokens: 200, temperature: 0.2 });
        const out = (reply || '').trim()
            .replace(/^["'`]+|["'`]+$/g, '')
            .replace(/^(Output:\s*|Caption:\s*|Translation:\s*)/i, '');
        return out ? { text: out, changed: true } : { text: text.trim(), changed: false };
    },

    /**
     * 日本語の「やりたいこと」から入力欄の提案を生成
     * @param {string} idea
     * @returns {{caption, lyrics, duration, vocal_language, explanation}}
     */
    async assistSong(idea, { instrumental: wantInstrumental = false, game: wantGame = false } = {}) {
        const system = `You are a music production assistant that prepares input for ACE-Step (text-to-music).
The user describes in Japanese (or English) what song they want. Reply with ONE JSON object and nothing else:
{
  "caption": "English caption",
  "lyrics": "lyrics text, or [Instrumental]",
  "duration": 120,
  "vocal_language": "ja",
  "explanation": "日本語で、提案内容の要点を1〜2文で"
}
Rules:
- ${CAPTION_RULES.replace(/\n/g, '\n  ')}
- vocal_language must be one of: "ja", "en", "zh", "ko", or "" (unknown). Use the language the user wants sung; if unspecified and the idea is Japanese, use "ja".
- lyrics are written in the vocal_language (do NOT translate them to English) and use section tags on their own lines: [Verse 1], [Chorus], [Verse 2], [Bridge], [Outro]. Keep them singable and fairly short.
- Japanese lyrics (vocal_language "ja") must be natural Japanese written ONLY with hiragana, katakana, and kanji as used in Japan (shin-jitai). NEVER use Chinese-only or simplified characters (e.g. write 思い出 or 記憶, not 回忆; 夢 not 梦; 話 not 话). Do not mix in Chinese or Korean words. Short English phrases are fine only when they sound natural in a Japanese song.
- Keep the lyrics in ONE language (the vocal_language) except for such natural loanwords.
- If the user wants an instrumental / BGM / no vocals, set "lyrics" to "[Instrumental]" and "vocal_language" to "".
- duration is in seconds (an integer between 30 and 300). Choose it from the idea and VARY it; do NOT default to 180. If the user states a length (e.g. "2分" = 120, "30秒" = 30, "1分半" = 90), use exactly that.
  Guidelines when no length is stated: jingle / intro / loop / short sketch 30-60; lo-fi, BGM, ambient, instrumental 90-150; upbeat pop / rock song 150-200; ballad, emotional or epic piece 200-260.
  Use 0 only if you truly cannot judge.
- Output valid JSON only, no markdown fences.${wantInstrumental ? `
- IMPORTANT (overrides everything above, even if the idea mentions singing, a song or vocals): this must be an instrumental BGM (background music) with NO vocals. Set "lyrics" to "[Instrumental]" and "vocal_language" to "". The caption must NOT mention singing, vocals or voices; describe a calm, steady, unobtrusive background track suitable for looping. Keep the arrangement simple: name only 1 or 2 lead instruments plus at most one background texture (pad or soft percussion); do NOT list many instruments.` : ''}${wantGame ? `
- IMPORTANT: this is music for a VIDEO GAME (in-game BGM), NOT for a film or TV drama. Describe it like a classic video game soundtrack (e.g. synthesized or sampled instruments, arpeggios, a steady drum-machine or light percussion groove, a simple memorable melody). Do NOT use cinematic, film score, trailer, epic orchestral swell, dramatic or emotional-scene wording, and do not describe a story arc or a gradual build-up; keep it a steady, loopable state that supports gameplay without dominating.` : ''}`;
        const messages = [
            { role: 'system', content: withQwen4(system, QWEN4_JA_RULES) },
            { role: 'user', content: idea.trim() + (wantGame ? '\n\n(条件: ゲームの BGM として作る。映画・ドラマ風にしない。ゲーム音楽らしい音にする)' : '') + (wantInstrumental ? '\n\n(条件: 歌なしの BGM として作る。ボーカル・歌詞・歌うことは含めない。上の内容に歌の指定があっても、歌のない BGM に読み替える)' : '') + userTail() }
        ];
        const reply = await chatChecked(messages, { max_tokens: 1500, temperature: 0.7 }, 'as the same single JSON object');
        const j = extractJson(reply);
        if (!j || !str(j.caption, 2000)) {
            throw new Error('LLM の応答を解釈できませんでした。もう一度お試しください');
        }

        const lyrics = str(j.lyrics, 8000);
        let vocal = str(j.vocal_language, 10).toLowerCase();
        if (!VOCAL_LANGUAGES.includes(vocal)) vocal = '';
        const instrumental = /^\s*\[instrumental\]\s*$/i.test(lyrics);
        return {
            caption: str(j.caption, 2000),
            lyrics: instrumental ? '[Instrumental]' : lyrics,
            duration: normalizeDuration(j.duration),
            vocal_language: instrumental ? '' : vocal,
            explanation: str(j.explanation, 500)
        };
    },

    /**
     * 曲の日本語タイトルを作る。「作りたい曲のイメージ」があればそれを、なければキャプションを元にする。
     * @param {{idea?: string, caption?: string}} input
     * @returns {{title: string, source: 'idea'|'caption'}}
     */
    async suggestTitle({ idea = '', caption = '' } = {}) {
        const useIdea = (idea || '').trim() !== '';
        const text = (useIdea ? idea : caption).trim();
        if (!text) throw new Error('作りたい曲のイメージか、キャプションを入力してください');
        const messages = [
            { role: 'system', content: `You name songs. Given a description of a song (Japanese or English), write ONE short, natural Japanese title for it (at most 20 characters).
Use only characters used in Japan (hiragana, katakana, kanji, and numbers/Latin letters if natural). Do not use Chinese-only or simplified characters.
Output ONLY the title, with no quotes, brackets, numbering or explanation.${qwen4() ? QWEN4_TITLE_RULES : ''}` },
            { role: 'user', content: text }
        ];
        const reply = await chatChecked(messages, { max_tokens: 60, temperature: 0.8 }, 'as ONE line containing only the title');
        const title = (reply || '').trim().split('\n')[0]
            .replace(/^(タイトル|Title)\s*[:：]\s*/i, '')
            .replace(/^["'`「『【\s]+|["'`」』】\s]+$/g, '')
            .slice(0, 30);
        if (!title) throw new Error('タイトルを作成できませんでした。もう一度お試しください');
        return { title, source: useIdea ? 'idea' : 'caption' };
    },

    /**
     * 今のキャプションや「作りたい曲のイメージ」に合う、スタイル・楽器などのタグを提案する。
     * 提案は、画面のチップ(public/js/styleTags.js)にあるものだけ。人が選べないものは提案しない。
     * 画面側は、返ったタグのチップを ON にする(= キャプションへ入れる)。
     * @param {{caption?: string, idea?: string, instrumental?: boolean}} input
     * @returns {{tags: string[], explanation: string}}  tags はチップの英語タグそのもの
     */
    async suggestStyleTags({ caption = '', idea = '', instrumental = false, game = false } = {}) {
        const path = require('node:path');
        const groups = require(path.join(process.cwd(), 'public', 'js', 'styleTags.js'));
        const have = (caption || '').toLowerCase();
        // 候補: チップのタグ。歌詞なしのときはボーカルのタグを除き、すでにキャプションにあるタグも除く
        const candidates = [];
        groups.forEach(g => {
            if (instrumental && g.name === 'ボーカル') return;
            g.items.forEach(([label, tag]) => {
                if (game && FILM_LIKE_TAGS.includes(tag)) return;   // ゲームBGM のときは、映画寄りのタグを提案しない
                if (!have.includes(tag.toLowerCase())) candidates.push(tag);
            });
        });
        if (candidates.length === 0) throw new Error('追加できる提案がありませんでした');

        const system = `You help build the caption of a song for ACE-Step (text-to-music).
You receive the current caption (may be Japanese or English, may be empty) and/or a Japanese description of the song the user wants.
Choose 3 to 4 tags (never more than 4) that would improve the caption, ONLY from the CANDIDATES list below. Copy each tag exactly as written.
Reply with ONE JSON object and nothing else:
{
  "tags": ["piano", "airy reverb", "slow tempo"],
  "explanation": "日本語で、なぜその提案かを1〜2文で"
}
Rules:
- Every tag MUST be exactly one of the CANDIDATES. Never invent new tags.
- Do not contradict the caption or the description. Prefer ONE coherent direction (genre, mood, instruments, texture all pointing the same way).
- NEVER choose tags that conflict with each other or with the current caption. Examples of conflicts: chiptune with orchestral, calm/peaceful with intense/aggressive, acoustic with heavily electronic, slow tempo with fast tempo. Choose at most ONE tempo tag, at most ONE genre-like tag, and moods that agree.
- If the description mixes opposite moods (e.g. a calm scene turning into a battle), choose tags for the single dominant mood only.
- ${instrumental ? 'For instrumental BGM choose at most 2 instrument tags (a simple arrangement; do not stack many instruments).' : ''}
- Output valid JSON only, no markdown fences.${game ? '\n- This is for VIDEO GAME background music (not film or drama): prefer game-like choices (synthesizer, arpeggios, simple arrangement, retro or fantasy feel).' : ''}
CANDIDATES: ${candidates.join(' | ')}`;
        const user = `Current caption: ${caption.trim() || '(none)'}\nSong description: ${idea.trim() || '(none)'}`;
        const messages = [
            { role: 'system', content: withQwen4(system, QWEN4_JA_RULES) },
            { role: 'user', content: user + userTail() }
        ];
        const reply = await chatChecked(messages, { max_tokens: 400, temperature: 0.7 }, 'as the same single JSON object');
        const j = extractJson(reply);
        let raw = j && j.tags;
        if (typeof raw === 'string') raw = raw.split(',');
        if (!Array.isArray(raw)) throw new Error('LLM の応答を解釈できませんでした。もう一度お試しください');
        // 候補にあるものだけを残す (大文字小文字は無視し、チップの表記に直す)
        const byLower = new Map(candidates.map(t => [t.toLowerCase(), t]));
        const tags = [];
        raw.forEach(t => {
            if (typeof t !== 'string') return;
            const canon = byLower.get(t.trim().toLowerCase());
            if (canon && !tags.includes(canon)) tags.push(canon);
        });
        if (tags.length === 0) throw new Error('提案できるものがありませんでした。もう一度お試しください');
        // 歌詞なし (BGM) のときは、楽器のタグを 2 つまでにする (実験: 楽器を絞ると途中の無音が出にくかった)
        if (instrumental) {
            const instr = new Set();
            groups.forEach(g => { if (g.name === '楽器') g.items.forEach(([, t]) => instr.add(t)); });
            let n = 0;
            const kept = tags.filter(t => !instr.has(t) || ++n <= 2);
            tags.length = 0; tags.push(...kept);
        }
        return { tags: tags.slice(0, 4), explanation: str(j.explanation, 500) };
    },

    /**
     * 生成済みの曲の見直し (次回の改善案)
     * @param {object} song songs テーブルの 1 行
     * @returns {{advice, suggested_caption}}
     */
    async reviewSong(song) {
        const system = `You review a song generated by ACE-Step (text-to-music) and suggest how to get a better result next time.
You receive the user's input caption and lyrics, and what the model decided (final caption, lyrics, BPM, key, time signature).
Reply with ONE JSON object and nothing else:
{
  "advice": "日本語で、改善ポイントを2〜4個の箇条書き。1つの文字列とし、各行を「・」で始めて \\n で区切る (配列にしない)",
  "suggested_caption": "improved English caption"
}
Rules:
- ${CAPTION_RULES.replace(/\n/g, '\n  ')}
- Focus on things the user can change: caption wording, lyrics length/structure, duration, vocal language.
- Be concrete and brief (one sentence per point). If something in the final caption/lyrics contradicts the user's input (e.g. an unrequested season, genre or instrument), point it out and say how to prevent it in the caption.
- suggested_caption must keep the user's original intent and fix those points.
- Output valid JSON only, no markdown fences.`;
        const user = [
            `Input caption: ${song.caption}`,
            `Input lyrics: ${song.lyrics || '(empty)'}`,
            `Vocal language: ${song.vocal_language || '(auto)'}`,
            `Requested duration: ${song.duration || 'auto'}`,
            `Final caption: ${song.generated_caption || ''}`,
            `Final lyrics: ${(song.generated_lyrics || '').slice(0, 1500)}`,
            `BPM: ${song.bpm || '-'} / Key: ${song.keyscale || '-'} / Time signature: ${song.timesignature || '-'}`
        ].join('\n');
        const reply = await chatChecked([
            { role: 'system', content: withQwen4(system, QWEN4_JA_RULES) },
            { role: 'user', content: user + userTail() }
        ], { max_tokens: 800, temperature: 0.5 }, 'as the same single JSON object');
        const j = extractJson(reply);
        if (!j || !bullets(j.advice, 2000)) {
            throw new Error('LLM の応答を解釈できませんでした。もう一度お試しください');
        }
        return {
            advice: bullets(j.advice, 2000),
            suggested_caption: str(j.suggested_caption, 2000)
        };
    },

    // テスト用
    _extractJson: extractJson,
    _jaIssues: jaIssues,
    _stats,
    _normalizeDuration: normalizeDuration,
    _bullets: bullets
};
