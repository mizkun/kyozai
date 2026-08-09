/* ============================================================
   線画SVGアイコン(絵文字の代替。docs/redesign/design-doc.md §9)
   - 読み込むと <body> 先頭にスプライトを注入する
   - 使い方: ICON('book')            → <svg class="ic"><use …></svg>
             ICON('play', 'icf')     → 塗りアイコン
   - 24pxグリッド・stroke 1.8・currentColor(feather系)
   ============================================================ */
(function () {
  'use strict';
  var SYMBOLS =
    '<symbol id="i-book" viewBox="0 0 24 24"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></symbol>' +
    '<symbol id="i-phones" viewBox="0 0 24 24"><path d="M4 18v-5a8 8 0 0 1 16 0v5"/><path d="M20 18a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3zM4 18a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1H4z"/></symbol>' +
    '<symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13a.5.5 0 0 0 .76.43l10.5-6.5a.5.5 0 0 0 0-.86L8.76 5.07a.5.5 0 0 0-.76.43z"/></symbol>' +
    '<symbol id="i-pause" viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.8" height="14" rx="1.2"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.2"/></symbol>' +
    '<symbol id="i-prev" viewBox="0 0 24 24"><path d="M18 6.6v10.8a.6.6 0 0 1-.93.5L9 12.5a.6.6 0 0 1 0-1l8.07-5.4a.6.6 0 0 1 .93.5z"/><rect x="5" y="6" width="2.4" height="12" rx="1.2"/></symbol>' +
    '<symbol id="i-next" viewBox="0 0 24 24"><path d="M6 6.6v10.8a.6.6 0 0 0 .93.5l8.07-5.4a.6.6 0 0 0 0-1L6.93 6.1a.6.6 0 0 0-.93.5z"/><rect x="16.6" y="6" width="2.4" height="12" rx="1.2"/></symbol>' +
    '<symbol id="i-check" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5 10-11"/></symbol>' +
    '<symbol id="i-home" viewBox="0 0 24 24"><path d="M3.5 10L12 3l8.5 7v9a1.5 1.5 0 0 1-1.5 1.5H14V14h-4v6.5H5A1.5 1.5 0 0 1 3.5 19z"/></symbol>' +
    '<symbol id="i-lib" viewBox="0 0 24 24"><path d="M12 2.5L2.5 7.5 12 12.5l9.5-5z"/><path d="M2.5 12l9.5 5 9.5-5M2.5 16.5l9.5 5 9.5-5"/></symbol>' +
    '<symbol id="i-news" viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M15.5 13.5h-7M15.5 17h-7M10 10H8.5"/></symbol>' +
    '<symbol id="i-compass" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></symbol>' +
    '<symbol id="i-map" viewBox="0 0 24 24"><path d="M8 5l-5 2v13l5-2 8 2 5-2V5l-5 2z"/><path d="M8 5v13M16 7v13"/></symbol>' +
    '<symbol id="i-layers2" viewBox="0 0 24 24"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/></symbol>' +
    '<symbol id="i-toolbox" viewBox="0 0 24 24"><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7"/><path d="M4 8h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 12h16M11 12v2h2v-2"/></symbol>' +
    '<symbol id="i-route" viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H14a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h5.5"/></symbol>' +
    '<symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3.5l7 3v5.2c0 4.4-2.7 7.6-7 9-4.3-1.4-7-4.6-7-9V6.5z"/><path d="M9 12l2 2 4-4"/></symbol>' +
    '<symbol id="i-briefcase" viewBox="0 0 24 24"><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><rect x="4" y="7" width="16" height="13" rx="2"/><path d="M4 12h16M11 12v2h2v-2"/></symbol>' +
    '<symbol id="i-building" viewBox="0 0 24 24"><path d="M5 20V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15"/><path d="M15 9h3a1 1 0 0 1 1 1v10M8 8h4M8 12h4M8 16h4"/></symbol>' +
    '<symbol id="i-pencil" viewBox="0 0 24 24"><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M14.5 6.5l3 3"/></symbol>' +
    '<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></symbol>' +
    '<symbol id="i-arrow-r" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>' +
    '<symbol id="i-chev-d" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></symbol>' +
    '<symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></symbol>' +
    '<symbol id="i-bookmark" viewBox="0 0 24 24"><path d="M7 3.5h10v17l-5-3.8-5 3.8z"/></symbol>';

  function mount() {
    if (document.getElementById('ds-icons')) return;
    var host = document.createElement('div');
    host.innerHTML = '<svg id="ds-icons" xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">' + SYMBOLS + '</svg>';
    document.body.insertBefore(host.firstChild, document.body.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  window.ICON = function (name, cls) {
    return '<svg class="' + (cls || 'ic') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  };
})();
