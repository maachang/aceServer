/**
 * 星評価 (5段階) の共通部品。jhtml.browser.js の後に読み込むこと。
 *   starsHtml(stars, id)  : 押せる星 (詳細ダイアログ用)。data-action="set-star" data-id data-stars
 *   starsView(stars)      : 表示だけの星 (履歴・一覧用。未評価は空文字)
 *   nextStars(now, clicked): 同じ星をもう一度押すと 0 (未評価) に戻す
 */
(function () {
    const { html, raw } = jhtml;
    window.starsHtml = (stars, id) => html`<span class="stars" data-id="${id}">${raw([1, 2, 3, 4, 5].map(n =>
        html`<button type="button" class="star ${n <= (stars || 0) ? 'on' : ''}" data-action="set-star" data-id="${id}" data-stars="${n}" title="星 ${n}">★</button>`).join(''))}</span>`;
    window.starsView = (stars) => stars > 0
        ? html`<span class="stars-view" title="星 ${stars}">${'★'.repeat(stars)}<span class="off">${'★'.repeat(5 - stars)}</span></span>` : '';
    window.nextStars = (now, clicked) => (now === clicked ? 0 : clicked);
})();
