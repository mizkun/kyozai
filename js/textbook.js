/* ============================================================
   教科書リーダー
   - スライダー(0〜100): 地の文は離散5段階、付属要素はしきい値で出現
   - レベル変更は「現在読んでいる位置から先」にだけ適用(足元を変えない)
   - 図はスライドの figure を再利用(@ type:'fig', slide:'F-1')
   ============================================================ */
(function () {
  'use strict';
  const D = window.DECK;
  const LS = 'ai-textbook-reader-v1';
  // 説明の深さ(5段)。UIは下部ドックのスライダー、内部は0-100値
  const DEPTH_NAMES = { 1: '入門', 2: 'やさしい', 3: '標準', 4: 'くわしい', 5: '専門' };

  const regById = {};
  D.registry.forEach(r => { regById[r.id] = r; });
  // スライドは遅延ロードされるので、索引はミス時に組み直す
  const slideCache = {};
  function slideById(id) {
    if (!slideCache[id]) {
      Object.values(D.slides).forEach(arr => arr.forEach(sl => { slideCache[sl.id] = sl; }));
    }
    return slideCache[id];
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isLvlObj = v => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).length > 0 && Object.keys(v).every(k => ['1', '2', '3'].includes(k));
  const pick = (v, l) => {
    if (!isLvlObj(v)) return v;
    for (let i = l; i >= 1; i--) if (v[i] != null) return v[i];
    for (let i = l + 1; i <= 3; i++) if (v[i] != null) return v[i];
    return null;
  };

  const state = { chapter: null, slider: 30 };
  let seqIds = null; // 研修セットの順読み(#seq=…)。保存はしない
  try { Object.assign(state, JSON.parse(localStorage.getItem(LS)) || {}); } catch (e) {}
  // 初回訪問はオンボーディング診断の深さを既定にする(welcome.htmlがtbLevelを保存)
  try {
    if (!localStorage.getItem(LS)) {
      const lv = +localStorage.getItem('tbLevel') || 0;
      if (lv) state.slider = { 1: 10, 2: 30, 3: 50, 4: 70, 5: 90 }[lv] || 30;
    }
  } catch (e) {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ chapter: state.chapter, slider: state.slider })); } catch (e) {} };

  const proseLevel = s => Math.min(5, 1 + Math.floor(s / 20));
  const figLevel = s => (s < 40 ? 1 : s < 80 ? 2 : 3);
  // 章一覧は存在索引(data/tb-index.js)から。本文はloadUnitで開いた時に読む
  const tbIndex = new Set(D.tbIndex || Object.keys(D.textbooks));
  const chapters = D.registry.filter(r => tbIndex.has(r.id));

  /* ---------- スライドの図・部品を再利用 ---------- */
  const md = s => mathify(esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'));
  function resolveFig(extra) {
    if (extra.html && !extra.slide) return `<div class="tb-fig">${extra.html}</div>`;
    const sl = slideById(extra.slide);
    if (!sl) return `<div class="tb-note"><p>(参照先の図 ${esc(extra.slide || '?')} が見つかりません)</p></div>`;
    const body = pick(sl.body, figLevel(state.slider)) || sl.body;
    if (!body) return '';
    if (body.figure) {
      const land = window.FIG ? window.FIG.render(body.figure) : (body.figure.svg || '');
      const port = window.FIG && window.FIG.renderPortrait ? window.FIG.renderPortrait(body.figure) : null;
      if (port) {
        // 縦型がある図はモバイル幅で縦型に切り替える(css/textbook.cssの.tb-fig-dual)
        return `<div class="tb-fig tb-fig-dual" data-figsrc="${esc(extra.slide)}"><div class="fig-land">${land}</div><div class="fig-port">${port}</div></div>`;
      }
      return `<div class="tb-fig" data-figsrc="${esc(extra.slide)}">${land}</div>`;
    }
    // 図以外のスライド部品(cards/table/plist/steps)も埋め込み描画できる
    if (body.cards) {
      return `<div class="tb-fig tb-embed"><div class="tb-cards">${body.cards.map(cd =>
        `<div class="tb-card">${cd.label ? `<div class="tc-l">${esc(cd.label)}</div>` : ''}<div class="tc-h">${md(cd.head)}</div><div class="tc-t">${md(cd.text)}</div></div>`).join('')}</div></div>`;
    }
    if (body.table) {
      const th = body.table.header.map(h => `<th>${md(h)}</th>`).join('');
      const trs = body.table.rows.map(r => '<tr>' + r.map(c => `<td>${md(c)}</td>`).join('') + '</tr>').join('');
      return `<div class="tb-fig tb-embed"><table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table></div>`;
    }
    if (body.plist) {
      return `<div class="tb-fig tb-embed"><ul class="tb-plist">${body.plist.map(it => {
        const o = typeof it === 'string' ? { text: it } : it;
        return `<li>${md(o.text)}</li>`;
      }).join('')}</ul></div>`;
    }
    if (body.steps) {
      return `<div class="tb-fig tb-embed"><ol class="tb-steps">${body.steps.map(s2 =>
        `<li><b>${md(s2.head)}</b> — ${md(s2.text)}</li>`).join('')}</ol></div>`;
    }
    return '';
  }
  function applyMinlv(root) {
    const fl = figLevel(state.slider);
    root.querySelectorAll('[data-minlv], [data-maxlv]').forEach(el => {
      const lo = +(el.dataset.minlv || 1), hi = +(el.dataset.maxlv || 3);
      el.style.display = (fl < lo || fl > hi) ? 'none' : '';
    });
  }

  /* ---------- 数式描画(KaTeX・オフライン同梱) ---------- */
  function texToHtml(tex, display) {
    if (window.katex) {
      try { return window.katex.renderToString(tex, { displayMode: !!display, throwOnError: false }); }
      catch (e) { /* fall through */ }
    }
    return esc(tex);
  }
  // 本文中の $...$ をインライン数式として描画
  function mathify(html) {
    return String(html).replace(/\$([^$<]{1,300}?)\$/g, (m, t) => texToHtml(t, false));
  }

  /* ---------- 節の描画 ----------
     スライダー未満の extras は描画しない(気配も出さない)。
     どのレベルでも、そのレベルの完成した教科書として静かに成立させる */
  function sectionHTML(sec, lvl) {
    // 時事パートには時点を明示する(asOf: 'YYYY-MM')
    const asof = sec.asOf
      ? `<span class="tb-asof">${esc(String(sec.asOf).replace(/^(\d{4})-0?(\d+)$/, '$1年$2月'))}時点の情報</span>` : '';
    let s = `<h2>${esc(sec.h)}${asof}</h2><div class="tb-body">${mathify(sec.body[lvl] || sec.body[3] || '')}</div>`;
    (sec.extras || []).slice().sort((a, b) => (a.score || 0) - (b.score || 0)).forEach(e => {
      if ((e.score || 0) > state.slider) return;
      if (e.type === 'fig') s += resolveFig(e);
      else if (e.type === 'formula') s += `<div class="tb-formula">${e.tex ? texToHtml(e.tex, true) : esc(e.html)}${e.note ? `<div class="tb-fnote">${mathify(esc(e.note))}</div>` : ''}</div>`;
      else if (e.type === 'column') s += `<aside class="tb-column"><h4>${esc(e.title || 'コラム')}</h4>${mathify(e.html)}</aside>`;
      else if (e.type === 'sources') s += `<div class="tb-sources"><span class="ts-t">出典(一次情報)</span><ul>${(e.items || []).map(it =>
        `<li><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.label)}</a></li>`).join('')}</ul></div>`;
      else s += `<div class="tb-note">${mathify(e.html)}</div>`;
    });
    return s;
  }

  function renderSection(el, sec, flash) {
    const lvl = proseLevel(state.slider);
    el.innerHTML = sectionHTML(sec, lvl);
    el.dataset.level = lvl;
    el.dataset.slider = state.slider;
    applyMinlv(el);
    if (flash) { el.classList.remove('tb-changed'); void el.offsetWidth; el.classList.add('tb-changed'); }
  }

  /* ---------- 章の描画(本文とスライドを遅延ロードしてから描く) ---------- */
  let loadSeq = 0;
  const unitOfSlide = sid => String(sid).replace(/-\d+$/, '');
  function skeletonHTML() {
    return `<div class="tb-skeleton" aria-label="読み込み中">
      <div class="sk sk-kicker"></div>
      <div class="sk sk-title"></div>
      <div class="sk sk-lead"></div>
      <div class="sk sk-lead short"></div>
      <div class="sk-actions"><i></i><i></i></div>
      ${[1, 2, 3].map(() => `<section class="sk-sec">
        <div class="sk sk-h"></div>
        <div class="sk sk-p"></div>
        <div class="sk sk-p"></div>
        <div class="sk sk-p short"></div>
      </section>`).join('')}
    </div>`;
  }
  let gateSwap = false; // 扉(全画面カード)の裏で差し替え中はViewTransitionを使わない
  function paintPage(html, transition, afterPaint) {
    const main = document.getElementById('tb-page');
    const apply = () => {
      main.innerHTML = html;
      if (afterPaint) afterPaint(main);
    };
    if (gateSwap) { apply(); return main; } // VTのスナップショットは最上位レイヤーに出て扉に被る
    if (transition && document.startViewTransition) {
      try { document.startViewTransition(apply); }
      catch (e) { apply(); }
    } else {
      apply();
      if (transition) {
        main.classList.remove('tb-fade-in');
        void main.offsetWidth;
        main.classList.add('tb-fade-in');
      }
    }
    return main;
  }
  function renderChapter(id) {
    const seq = ++loadSeq;
    state.chapter = id; save();
    pushChapterUrl(id);
    const main = document.getElementById('tb-page');
    if (!D.loadUnit) { renderChapterBody(id, true); return; }
    if (!D.textbooks[id]) paintPage(skeletonHTML(), true);
    D.loadUnit(id).then(() => {
      if (seq !== loadSeq) return;
      const tb = D.textbooks[id];
      if (!tb) return renderChapterBody(id, true);
      // 図参照が他ユニットのスライドを指す場合は追いロードしてから描く
      const refs = new Set();
      tb.sections.forEach(sec => (sec.extras || []).forEach(e => {
        if (e.type === 'fig' && e.slide) {
          const u = unitOfSlide(e.slide);
          if (u && u !== id) refs.add(u);
        }
      }));
      return Promise.all([...refs].map(u => D.loadUnit(u))).then(() => {
        if (seq !== loadSeq) return;
        renderChapterBody(id, true);
      });
    }).catch(() => {
      if (seq !== loadSeq) return;
      main.innerHTML = '<div class="tb-empty">読み込みに失敗しました。ページを再読み込みしてください</div>';
    });
  }
  function renderChapterBody(id, transition) {
    const tb = D.textbooks[id], reg = regById[id];
    if (!tb) { paintPage('<div class="tb-empty">この章はまだ書かれていません</div>', transition); return; }
    const ci = chapters.findIndex(c => c.id === id);
    let prev = chapters[ci - 1], next = chapters[ci + 1];
    // 研修セットの順読み(#seq): この章がセットに含まれるなら前後もセットの並びに従う
    let seqChip = '';
    if (seqIds) {
      const si = seqIds.indexOf(id);
      if (si >= 0) {
        prev = si > 0 ? regById[seqIds[si - 1]] : null;
        next = si < seqIds.length - 1 ? regById[seqIds[si + 1]] : null;
        seqChip = `<span class="tb-seqchip">研修セットの順 ${si + 1} / ${seqIds.length}</span>`;
      }
    }
    state.nextCh = next ? { id: next.id, name: next.name } : null; // 追いスクロール送り用
    paintPage(`
      <div class="tb-kicker">${esc(reg.genre)}${seqChip}</div>
      <h1>${esc(reg.name)}</h1>
      <p class="tb-lead">${esc(reg.lead)}</p>
      <div class="tb-actions">
        <a href="watch.html#watch=${esc(id)}">${window.ICON ? window.ICON('play') : ''}授業</a>
        <a href="podcast.html#u=${esc(id)}">${window.ICON ? window.ICON('phones') : ''}Podcast</a>
      </div>
      ${tb.sections.map((sec, i) => `<section class="tb-sec" data-i="${i}"></section>`).join('')}
      <div class="tb-donecard" id="tb-donecard"></div>
      <div class="tb-endnav">
        ${next ? `<button class="tb-scrollnext" id="tb-scrollnext">
          <span class="sn-arrow">${window.ICON ? window.ICON('chev-d') : ''}</span>
          <span class="sn-hint">このまま下へスクロールで、読了して次の章へ</span>
          <span class="sn-next">${esc(next.name)}</span>
        </button>` : '<div class="tb-fin">この並びでは、これが最後の章です</div>'}
        ${prev ? `<button class="tb-prevlink" id="tb-prev">← 前の章: ${esc(prev.name)}</button>` : ''}
      </div>`, transition, main => {
      main.querySelectorAll('.tb-sec').forEach((el, i) => renderSection(el, tb.sections[i], false));
      renderDoneCard(id);
      const pv = document.getElementById('tb-prev');
      if (pv) pv.onclick = () => { renderChapter(prev.id); scrollTo(0, 0); renderSidebar(); };
      const sn = document.getElementById('tb-scrollnext');
      if (sn) sn.onclick = () => triggerNext(); // タップでも同じ扉遷移(読了して次へ)
    });
    document.title = `${reg.name} — ${(window.SITE && window.SITE.name) || ''}`;
  }

  /* ---------- 章末の完了カード(進捗はjs/learner.js経由でFirestoreにも同期) ---------- */
  function renderDoneCard(id) {
    const box = document.getElementById('tb-donecard');
    if (!box || !window.LEARN) return;
    const paint = () => {
      const on = window.LEARN.progress.has(id);
      if (!on && state.nextCh) {
        // 次の章がある間はボタンを出さない(下スクロールで進めば自動で読了になる)
        box.innerHTML = '';
        return;
      }
      box.innerHTML = `<button type="button" class="${on ? 'is-done' : ''}">${window.ICON ? window.ICON('bookmark', on ? 'icf' : 'ic') : ''}${on ? '読了' : 'この章を読了にする'}</button>` +
        (on ? '<div class="hint">もう一度押すと取り消せます</div>' : '');
      box.querySelector('button').onclick = () => {
        const now = window.LEARN.progress.toggle(id);
        if (now) window.LEARN.progress.mark(id, 'textbook'); // 読了の記録は残す(取り消しても消さない)
        paint();
      };
    };
    paint();
  }

  /* ---------- スライダー(現在位置から先に適用) ---------- */
  function firstUnreadSection() {
    const secs = [...document.querySelectorAll('.tb-sec')];
    const top = window.scrollY + 150;
    const idx = secs.findIndex(s => s.offsetTop + s.offsetHeight > top);
    return idx < 0 ? Math.max(0, secs.length - 1) : idx;
  }
  function setSlider(val, fromIdx) {
    state.slider = Math.max(0, Math.min(100, val)); save();
    const tb = D.textbooks[state.chapter];
    if (!tb) return;
    const cut = fromIdx != null ? fromIdx : firstUnreadSection();
    document.querySelectorAll('.tb-sec').forEach(el => {
      const i = +el.dataset.i;
      if (i < cut) return; // 読了部分は書き換えない(足元が変わる酔いの防止)
      const changed = +el.dataset.slider !== state.slider;
      renderSection(el, tb.sections[i], changed);
    });
    updateChip();
  }
  function updateChip() {
    const name = document.getElementById('tb-depth-name');
    const r = document.getElementById('tb-range');
    if (name) name.textContent = DEPTH_NAMES[proseLevel(state.slider)];
    if (r && +r.value !== state.slider) r.value = state.slider;
  }

  /* ---------- サイドバー ---------- */
  function renderSidebar() {
    const side = document.getElementById('tb-side');
    let html = '';
    D.genres.forEach(g => {
      const rows = D.registry.filter(r => r.genre === g);
      if (!rows.length) return;
      const built = rows.filter(r => tbIndex.has(r.id));
      if (!built.length) return;
      html += `<div class="ts-genre">${esc(g)}</div>`;
      rows.forEach(r => {
        const has = tbIndex.has(r.id);
        html += `<button data-ch="${esc(r.id)}" ${has ? '' : 'disabled'} class="${state.chapter === r.id ? 'active' : ''}">${esc(r.name)}</button>`;
      });
    });
    html += `<div class="ts-genre">表示設定</div>
    <div class="ts-set">
      <button id="tb-size" type="button"></button>
      <button id="tb-font" type="button"></button>
    </div>`;
    side.innerHTML = html;
    bindDisplayControls();
    side.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => {
      renderChapter(b.dataset.ch); scrollTo(0, 0); renderSidebar();
    });
  }

  /* ---------- 起動 ---------- */
  document.body.className = 'tbk';
  document.getElementById('app').innerHTML = `
    <button class="tb-navtoggle" id="tb-navtoggle" title="目次を開閉" aria-label="目次を開閉"><span class="ntg"><i></i><i></i><i></i></span></button>
    <div class="tb-scrim" id="tb-scrim"></div>
    <nav class="tb-side" id="tb-side"></nav>
    <div class="tb-readbar"><i id="tb-readbar-i"></i></div>
    <div class="tb-dock2" id="tb-dock2">
      <div class="dk-track">
        <span class="dk-bubble" id="tb-depth-name"></span>
        <input type="range" id="tb-range" min="0" max="100" step="1" value="${state.slider}" title="説明の深さ(いま読んでいる場所から先が書き換わります)">
      </div>
      <div class="dk-scale"><span>入門</span><span>専門</span></div>
    </div>
    <div class="tb-main"><div class="tb-page" id="tb-page"></div></div>`;

  // 深さスライダー(動かすと現在位置から先の説明が書き換わる — v1の体験を新デザインで)
  const range = document.getElementById('tb-range');
  range.addEventListener('input', () => setSlider(+range.value));
  // 表示設定(本文フォント・文字サイズ) — 左ペインの「表示設定」から。使用頻度が低いためドックには置かない
  const SIZES = [{ k: 'm', n: '中' }, { k: 'l', n: '大' }, { k: 'xl', n: '特大' }];
  function applyDisplayPrefs() {
    const serif = localStorage.getItem('tbFont') === 'serif';
    document.body.classList.toggle('tb-serif', serif);
    const k = localStorage.getItem('tbSize') || 'm';
    document.body.classList.toggle('tb-size-l', k === 'l');
    document.body.classList.toggle('tb-size-xl', k === 'xl');
    const fontBtn = document.getElementById('tb-font');
    const sizeBtn = document.getElementById('tb-size');
    if (fontBtn) fontBtn.textContent = '書体: ' + (serif ? '明朝' : 'ゴシック');
    if (sizeBtn) sizeBtn.textContent = '文字: ' + (SIZES.find(x => x.k === k) || SIZES[0]).n;
  }
  function bindDisplayControls() {
    const fontBtn = document.getElementById('tb-font');
    const sizeBtn = document.getElementById('tb-size');
    if (fontBtn) fontBtn.onclick = () => {
      localStorage.setItem('tbFont', localStorage.getItem('tbFont') === 'serif' ? 'gothic' : 'serif');
      applyDisplayPrefs();
    };
    if (sizeBtn) sizeBtn.onclick = () => {
      const k = localStorage.getItem('tbSize') || 'm';
      const i = SIZES.findIndex(x => x.k === k);
      localStorage.setItem('tbSize', SIZES[(i + 1) % SIZES.length].k);
      applyDisplayPrefs();
    };
    applyDisplayPrefs();
  }
  applyDisplayPrefs();
  // 読了プログレスバー
  addEventListener('scroll', () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    const bar = document.getElementById('tb-readbar-i');
    if (bar) bar.style.width = (h > 0 ? Math.min(100, Math.max(0, scrollY / h * 100)) : 0) + '%';
  }, { passive: true });

  // サイドバー開閉(状態はlocalStorageに保持)
  const NAV_LS = 'tbSideClosedV2';
  function toggleSide() {
    const closed = document.body.classList.toggle('side-closed');
    try { localStorage.setItem(NAV_LS, closed ? '1' : '0'); } catch (e) {}
  }
  // 保存された開閉状態を復元。未設定の初回は本文を主役にするため閉じた状態で始める
  try {
    const nv = localStorage.getItem(NAV_LS);
    if (nv !== '0') {
      document.body.classList.add('side-closed');
    }
  } catch (e) {}
  document.getElementById('tb-navtoggle').onclick = toggleSide;
  // ペインの外側(スクリム)タップで閉じる(モバイル)
  document.getElementById('tb-scrim').onclick = () => {
    if (!document.body.classList.contains('side-closed')) toggleSide();
  };

  /* ---- モバイル: 読み進み中はUIを隠す(下へスクロール=隠す / 上へ=出す) ---- */
  let chromeY = window.scrollY, chromeHidden = false;
  function setChrome(hidden) {
    if (hidden === chromeHidden) return;
    chromeHidden = hidden;
    document.body.classList.toggle('chrome-hidden', hidden);
  }
  addEventListener('scroll', () => {
    const y = window.scrollY;
    const dy = y - chromeY;
    chromeY = y;
    if (!matchMedia('(max-width: 768px)').matches) { setChrome(false); return; }
    if (!document.body.classList.contains('side-closed')) { setChrome(false); return; } // 目次ペインが開いている間は出したまま
    if (y < 90) { setChrome(false); return; }
    if (dy > 6) setChrome(true);
    else if (dy < -6) setChrome(false);
  }, { passive: true });

  /* ---- 底での追いスクロール: 次章の扉カードを引き上げて読了→次へ ----
     章の底でさらに下へスクロールすると、次章のプレビューカードが下端から
     スクロールに追従してせり上がる。引き切ると現在章を読了にして次章へ */
  const PULL_NEED = 340;
  let pull = 0, pullTimer = null, pullTouchY = null, pullLockUntil = 0, cardFor = null;
  function atBottom() {
    return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  }
  // 扉遷移中のスクロールロック解除(タイマー不発でも操作・復帰時に必ず外れる)
  let gateUnlockDue = 0;
  function unlockGate(toTop) {
    if (document.documentElement.style.overflow !== 'hidden') return;
    document.documentElement.style.overflow = '';
    gateUnlockDue = 0;
    if (toTop) scrollTo(0, 0);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && gateUnlockDue && Date.now() > gateUnlockDue) unlockGate(true);
  });
  function cardEl() {
    let el = document.getElementById('tb-nextcard');
    if (!el) {
      el = document.createElement('div');
      el.id = 'tb-nextcard';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<span class="nc-ribbon">' + (window.ICON ? window.ICON('bookmark', 'icf') : '') + '</span>' +
        '<p class="nc-kicker"></p><h3 class="nc-title"></h3><p class="nc-lead"></p><p class="nc-state"></p>';
      document.body.appendChild(el);
    }
    return el;
  }
  function paintCard() {
    const el = cardEl();
    const nx = state.nextCh;
    if (nx && cardFor !== nx.id) {
      cardFor = nx.id;
      const r = regById[nx.id] || {};
      el.querySelector('.nc-kicker').textContent = '次の章 — ' + (r.genre || '');
      el.querySelector('.nc-title').textContent = nx.name;
      el.querySelector('.nc-lead').textContent = r.lead || '';
      el.querySelector('.nc-state').textContent = 'そのまま引き上げると、この章を読了にして進みます';
    }
    return el;
  }
  function resetPull() {
    pull = 0;
    clearTimeout(pullTimer);
    const el = document.getElementById('tb-nextcard');
    if (el) { el.classList.remove('drag', 'near'); el.style.transform = ''; }
  }
  function triggerNext() {
    if (Date.now() < pullLockUntil || !state.nextCh) return;
    {
      const cur = state.chapter, nx = state.nextCh;
      if (window.LEARN) {
        window.LEARN.progress.setDone(cur);
        window.LEARN.progress.mark(cur, 'textbook');
      }
      // カードをロック位置に収めて読了スタンプ
      const el = paintCard();
      el.classList.remove('drag', 'near');
      el.style.transform = '';
      el.classList.add('go');
      // カードが全画面に広がって次章の「扉」になる → フェードで新章の先頭が現れる
      // (同じ見た目のページが下で差し替わるだけだと切り替わりが知覚できないため)
      void el.offsetWidth; // 強制リフローで go を確定させてから expand(rAFはバックグラウンドで止まる)
      el.classList.add('expand');
      el.querySelector('.nc-state').textContent = `「${(regById[cur] || {}).name || ''}」を読了にしました`;
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
      // 慣性スクロールを殺してから次章へ(残った勢いで新章が高速スクロールされるのを防ぐ)
      pullLockUntil = Date.now() + 1700;
      pullTouchY = null;
      pull = 0;
      clearTimeout(pullTimer);
      const de = document.documentElement;
      de.style.overflow = 'hidden';
      gateUnlockDue = Date.now() + 650;
      chromeY = 0;
      // 扉が画面を覆いきってから、裏で章を差し替える(スケルトンやスクロールジャンプを見せない)
      gateSwap = true;
      setTimeout(() => {
        renderChapter(nx.id);
        renderSidebar();
        scrollTo(0, 0);
      }, 420);
      setTimeout(() => { unlockGate(true); }, 650);
      setTimeout(() => { unlockGate(true); }, 1800); // 保険(バックグラウンドでのタイマー間引き対策)
      setTimeout(() => {
        const el2 = document.getElementById('tb-nextcard');
        if (el2) {
          el2.classList.add('away');
          setTimeout(() => { el2.classList.remove('go', 'expand', 'away'); }, 600);
        }
        cardFor = null; // 次回は新しい次章で描き直す
        gateSwap = false;
      }, 1500);
    }
  }
  function addPull(dy) {
    if (Date.now() < pullLockUntil) return;
    if (!state.nextCh || !atBottom()) { resetPull(); return; }
    pull += dy;
    if (pull >= PULL_NEED) { triggerNext(); return; }
    // ドラッグ追従: カードが引き上げ量に合わせてせり上がる
    const el = paintCard();
    el.classList.add('drag');
    const p = Math.min(1, pull / PULL_NEED);
    el.style.transform = `translateX(-50%) translateY(${((1 - p) * 103).toFixed(1)}%)`;
    el.classList.toggle('near', p > 0.75);
    clearTimeout(pullTimer);
    pullTimer = setTimeout(() => resetPull(), 900);
  }
  addEventListener('wheel', ev => {
    if (gateUnlockDue && Date.now() > gateUnlockDue + 250) unlockGate(false);
    if (ev.deltaY > 0) addPull(ev.deltaY);
  }, { passive: true });
  addEventListener('touchstart', ev => {
    if (gateUnlockDue && Date.now() > gateUnlockDue + 250) unlockGate(false);
    pullTouchY = ev.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchmove', ev => {
    if (pullTouchY == null) return;
    const dy = pullTouchY - ev.touches[0].clientY;
    pullTouchY = ev.touches[0].clientY;
    if (dy > 0) addPull(dy * 1.6); // タッチはホイールより移動量が小さいため増幅
  }, { passive: true });
  addEventListener('touchend', () => { pullTouchY = null; }, { passive: true });

  /* ---- 現在地をURLへ反映(リロード・戻る/進む・章単位の共有) ----
     章移動のたびにハッシュを更新する。#seq/#deck で開いた場合は文脈ごと保持 */
  let deckId = null;       // #deck=<guid> で開いた場合のGUID
  let urlInited = false;   // 初回は履歴を増やさない(replace)
  let nextUrlReplace = false;
  function chapterHash(id) {
    if (deckId) return '#deck=' + deckId + '&ch=' + id;
    if (seqIds) return '#seq=' + seqIds.join(',') + '&ch=' + id;
    return '#ch=' + id;
  }
  function pushChapterUrl(id) {
    const h = chapterHash(id);
    if (location.hash === h) { urlInited = true; return; }
    const replace = !urlInited || nextUrlReplace;
    urlInited = true;
    nextUrlReplace = false;
    try {
      if (replace) history.replaceState(null, '', h);
      else history.pushState(null, '', h);
    } catch (e) {}
  }
  // 戻る/進むボタン: ハッシュのch部分を反映(#seq/#deckの文脈は既に保持されている)
  addEventListener('hashchange', () => {
    const m = location.hash.match(/[#&]ch=([A-Za-z0-9-]+)/);
    const id = m && tbIndex.has(m[1]) ? m[1] : null;
    if (id && id !== state.chapter) {
      renderChapter(id);
      scrollTo(0, 0);
      renderSidebar();
    }
  });

  // #ch=TD3&s=90 で章とスライダーを直接指定できる(共有・検証用)
  const hm = location.hash.match(/^#ch=([A-Za-z0-9-]+)(?:&s=(\d{1,3}))?$/);
  if (hm) {
    if (tbIndex.has(hm[1])) state.chapter = hm[1];
    if (hm[2] != null) state.slider = Math.max(0, Math.min(100, +hm[2]));
  }
  // #seq=B,D,… 研修セットの構成順で通し読み(研修セット作成の予習導線から)
  const sq = location.hash.match(/^#seq=([A-Za-z0-9,\-]+)(?:&ch=([A-Za-z0-9-]+))?$/);
  if (sq) {
    const ids = sq[1].split(',').filter((v, i, a) => tbIndex.has(v) && a.indexOf(v) === i);
    if (ids.length) {
      seqIds = ids;
      state.chapter = sq[2] && ids.includes(sq[2]) ? sq[2] : ids[0];
    }
  }
  // #deck=<guid>(&ch=)研修セットのGUID(/text/<guid> の受け口)。ローカル→Firestoreで解決して順読みへ
  const dq = location.hash.match(/^#deck=([A-Za-z0-9]+)(?:&ch=([A-Za-z0-9-]+))?$/);
  if (dq && window.DECKSTORE && window.DECKSPEC) {
    deckId = dq[1];
    window.DECKSTORE.fetchDeck(dq[1]).then(p => {
      if (!p || !p.spec) return;
      const ids = window.DECKSPEC.parseSpec(p.spec)
        .filter(e => e.unit && tbIndex.has(e.unit)).map(e => e.unit)
        .filter((v, i, a) => a.indexOf(v) === i);
      if (!ids.length) return;
      seqIds = ids;
      state.chapter = dq[2] && ids.includes(dq[2]) ? dq[2] : ids[0];
      nextUrlReplace = true; // 解決による描き直しは履歴を増やさない
      renderChapter(state.chapter);
      renderSidebar();
      scrollTo(0, 0);
    });
  }

  if (!chapters.length) {
    document.getElementById('tb-page').innerHTML = '<div class="tb-empty">教科書データがまだありません(data/textbooks/ に追加してください)</div>';
  } else {
    if (!state.chapter || !tbIndex.has(state.chapter)) state.chapter = chapters[0].id;
    renderChapter(state.chapter);
  }
  renderSidebar();
  updateChip();
})();
