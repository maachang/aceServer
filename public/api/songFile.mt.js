/**
 * 楽曲音声ファイル取得 API (ID 指定 / Range 対応)
 * GET /api/songFile?id=123            : 再生用
 * GET /api/songFile?id=123&download=1 : ダウンロード用
 */
exports.handler = async function() {
    const songModel = $loadLib('songModel.js');
    const fs = $require('fs');
    const id = parseInt($request.getQuery('id', '0'), 10);

    if (!id) {
        $response.status(400);
        return { success: false, error: 'IDが指定されていません' };
    }

    try {
        const item = songModel.getById(id);
        if (!item || !item.audio_path) {
            $response.status(404);
            return { success: false, error: '楽曲が見つかりません' };
        }
        const fullPath = songModel.audioFullPath(item.audio_path);
        if (!fs.existsSync(fullPath)) {
            $response.status(404);
            return { success: false, error: '音声ファイルが見つかりません' };
        }

        const data = fs.readFileSync(fullPath);
        const total = data.length;
        const isWav = item.audio_format === 'wav';
        $response.contentType(isWav ? 'audio/wav' : 'audio/mpeg');
        $response.header('Accept-Ranges', 'bytes');
        $response.header('Cache-Control', 'no-cache');
        if ($request.getQuery('download', '') === '1') {
            $response.header('Content-Disposition', `attachment; filename="song_${id}.${isWav ? 'wav' : 'mp3'}"`);
        }

        // シーク再生用の Range 対応
        const range = $request.getHeader('range');
        const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
        if (m && (m[1] !== '' || m[2] !== '')) {
            let start, end;
            if (m[1] === '') {
                start = Math.max(total - parseInt(m[2], 10), 0);
                end = total - 1;
            } else {
                start = parseInt(m[1], 10);
                end = m[2] === '' ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
            }
            if (start > end || start >= total) {
                $response.status(416);
                $response.header('Content-Range', `bytes */${total}`);
                return '';
            }
            $response.status(206);
            $response.header('Content-Range', `bytes ${start}-${end}/${total}`);
            return data.subarray(start, end + 1);
        }
        return data;
    } catch (e) {
        $response.status(500);
        return { success: false, error: e.message };
    }
};
