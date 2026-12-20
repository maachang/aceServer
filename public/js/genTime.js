/**
 * genTime.js - 生成にかかった時間の表示 (一覧・編集画面で共通)
 *   genTimeText(ms) : 60秒未満は「93.4秒」、60秒以上は「5分23秒」。記録なし(0 以下) は空文字
 */
(function () {
    window.genTimeText = (ms) => {
        const n = Number(ms);
        if (!(n > 0)) return '';
        if (n < 59950) return (n / 1000).toFixed(1) + '秒';
        const total = Math.round(n / 1000);
        return Math.floor(total / 60) + '分' + String(total % 60).padStart(2, '0') + '秒';
    };
})();
