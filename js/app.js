/* ============================================================
   AI講義スライドライブラリ — フレームワーク
   研修セット作成(モジュール選択・難易度・色設定)+ プレゼンタ
   スライドは構造化データ(<content>/modules/*.js)から固定骨格で描画する
   起動: コンテンツの読み込み完了後にページが APP_BOOT() を呼ぶ
        (CONTENT.loadAll().then(APP_BOOT) — js/content-load.js)
   ============================================================ */
window.APP_BOOT = function () {
  'use strict';
  const D = window.DECK;
  const app = document.getElementById('app');
  const LS = 'ai-lecture-lib-v1';

  /* ---------- レジストリとスライドの結合 ---------- */
  const modules = D.registry.map(r => Object.assign({}, r, { slides: D.slides[r.id] || null }));
  const modById = {};
  modules.forEach(m => { modById[m.id] = m; });

  /* ---------- ユーティリティ ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  // KaTeX(同梱)による数式描画。$...$ はインライン数式
  function texToHtml(tex, display) {
    if (window.katex) {
      try { return window.katex.renderToString(tex, { displayMode: !!display, throwOnError: false }); }
      catch (e) { /* fall through */ }
    }
    return esc(tex);
  }
  const mathify = html => String(html).replace(/\$([^$<]{1,300}?)\$/g, (m, t) => texToHtml(t, false));
  const isLvlObj = v => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).length > 0 && Object.keys(v).every(k => k === '1' || k === '2' || k === '3');
  function pick(v, l) {
    if (!isLvlObj(v)) return v;
    for (let i = l; i >= 1; i--) if (v[i] != null) return v[i];
    for (let i = l + 1; i <= 3; i++) if (v[i] != null) return v[i];
    return null;
  }

  /* ---------- 状態・設定 ---------- */
  const state = { screen: 'admin', config: null, playlist: [], pos: 0, noteOn: false };

  function defaultConfig() {
    const mods = {};
    modules.forEach(m => { mods[m.id] = { on: !!m.slides, level: (m.levels || [1])[0] }; });
    return { accent: '#7724EB', accent2: '#0F766E', order: modules.map(m => m.id), modules: mods, demos: {}, activePreset: null, covers: true, sums: true };
  }
  function loadConfig() {
    try {
      const j = JSON.parse(localStorage.getItem(LS));
      if (!j || !j.modules) return null;
      const c = defaultConfig();
      if (j.accent) c.accent = j.accent;
      if (j.accent2) c.accent2 = j.accent2;
      modules.forEach(m => {
        const s = j.modules[m.id];
        if (!s) return;
        c.modules[m.id].on = !!s.on && !!m.slides;
        if ((m.levels || [1]).includes(s.level)) c.modules[m.id].level = s.level;
      });
      if (typeof j.activePreset === 'string') c.activePreset = j.activePreset;
      if (j.covers === false) c.covers = false;
      if (j.sums === false) c.sums = false;
      if (j.demos && typeof j.demos === 'object') {
        Object.keys(j.demos).forEach(k => {
          const v = j.demos[k];
          if (typeof v === 'string') c.demos[k] = { l: 'デモ', t: v }; // 旧形式(文字列)からの移行
          else if (v && typeof v === 'object' && typeof v.t === 'string') {
            const l = typeof v.l === 'string' ? v.l : '';
            if (v.ti) c.demos[k] = { ti: true, l, t: v.t };            // タイトルページ
            else if (v.ag) c.demos[k] = { ag: true, l: l || 'アジェンダ', t: '' }; // アジェンダ
            else if (v.s) c.demos[k] = { s: true, l, t: v.t };         // 扉
            else c.demos[k] = { l: l || 'デモ', t: v.t };              // 区切り
          }
        });
      }
      if (Array.isArray(j.order)) {
        const ord = j.order.filter(id => modById[id] || (typeof id === 'string' && id.charAt(0) === '~' && c.demos[id.slice(1)] != null));
        modules.forEach(m => { if (!ord.includes(m.id)) ord.push(m.id); });
        c.order = ord;
      }
      return c;
    } catch (e) { return null; }
  }
  function saveConfig() {
    try { localStorage.setItem(LS, JSON.stringify(state.config)); } catch (e) {}
    syncActivePreset();
  }
  // 呼び出し中のプリセットは随時保存: 構成が変わるたびローカルの写しを更新し、
  // 共有URLの実体(Firestore)へは800msデバウンスで反映する。「上書き保存」ボタンは廃止
  let presetSyncT = null;
  function syncActivePreset() {
    if (window.WATCH_ONLY) return; // 学習者の視聴でプリセットに触れない
    const c = state.config;
    if (!c || !c.activePreset || !window.DECKSPEC) return;
    const presets = loadPresets();
    const p = presets.find(x => x.id === c.activePreset);
    if (!p) return;
    const spec = currentSpec();
    const ac = c.accent.slice(1), ac2 = c.accent2.slice(1);
    if (p.spec === spec && p.ac === ac && p.ac2 === ac2) return;
    p.spec = spec;
    p.ac = ac;
    p.ac2 = ac2;
    p.at = new Date().toISOString();
    savePresets(presets);
    clearTimeout(presetSyncT);
    presetSyncT = setTimeout(() => { if (window.DECKSTORE) window.DECKSTORE.save(p); }, 800);
    savedBlip();
  }
  // 保存の合図: 右上に小さく「保存済み」を1.4秒だけ出す(投影中は出さない)
  let savedBlipT = null;
  function savedBlip() {
    if (state.screen !== 'admin') return;
    let el = document.getElementById('savedblip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'savedblip';
      el.textContent = '保存済み';
      document.body.appendChild(el);
    }
    el.classList.add('on');
    clearTimeout(savedBlipT);
    savedBlipT = setTimeout(() => el.classList.remove('on'), 1400);
  }

  /* ---------- セットのプリセット(ローカル保存・GUID風IDでURL化) ---------- */
  const PRESET_LS = 'deckPresets';
  function loadPresets() {
    try { const a = JSON.parse(localStorage.getItem(PRESET_LS)); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function savePresets(a) { try { localStorage.setItem(PRESET_LS, JSON.stringify(a)); } catch (e) {} }
  function genPresetId() {
    try { return crypto.randomUUID().replace(/-/g, '').slice(0, 8); }
    catch (e) { return Math.random().toString(36).slice(2, 10); }
  }
  // プリセットの共有URL(https配信時はGUIDパス3本、file://等はハッシュ形式で同等に動く)
  function deckUrl(kind, id) {
    if (location.protocol === 'https:') return `${location.origin}/${kind}/${id}`;
    const adminUrl = location.href.split('#')[0];
    if (kind === 'lecture') return `${adminUrl}#deck=${id}`;
    const root = adminUrl.replace(/admin\/(index\.html)?$/, '');
    return `${root}${kind === 'text' ? 'textbook.html' : 'podcast.html'}#deck=${id}`;
  }
  // セット構成(spec文字列+色)を現在の設定に適用する。変換仕様は js/deck-spec.js
  function applyDeck(specStr, ac, ac2) {
    const c = state.config;
    modules.forEach(m => {
      c.modules[m.id].on = false;
      delete c.modules[m.id].cover;
      delete c.modules[m.id].sum;
    });
    c.demos = {};
    c.covers = true;
    c.sums = true;
    const ord = [];
    window.DECKSPEC.parseSpec(specStr).forEach(ent => {
      if (ent.opt != null) {
        if (ent.opt === 'nocover') c.covers = false;
        if (ent.opt === 'nosum') c.sums = false;
        return;
      }
      if (ent.lect != null) {
        const k = genPresetId();
        c.demos[k] = { ti: true, l: ent.lect, t: ent.sub || '' };
        ord.push('~' + k);
        return;
      }
      if (ent.agenda != null) {
        const k = genPresetId();
        c.demos[k] = { ag: true, l: ent.agenda, t: '' };
        ord.push('~' + k);
        return;
      }
      if (ent.section != null) {
        const k = genPresetId();
        c.demos[k] = { s: true, l: ent.section, t: ent.lead || '' };
        ord.push('~' + k);
        return;
      }
      if (ent.demo != null) {
        const k = genPresetId();
        c.demos[k] = { l: ent.label || 'デモ', t: ent.demo };
        ord.push('~' + k);
        return;
      }
      const m = modById[ent.unit];
      if (!m || !m.slides || ord.includes(ent.unit)) return;
      c.modules[ent.unit].on = true;
      if (ent.level && (m.levels || [1]).includes(ent.level)) c.modules[ent.unit].level = ent.level;
      if (ent.cover != null) c.modules[ent.unit].cover = ent.cover;
      if (ent.sum != null) c.modules[ent.unit].sum = ent.sum;
      ord.push(ent.unit);
    });
    modules.forEach(m => { if (!ord.includes(m.id)) ord.push(m.id); });
    c.order = ord;
    if (ac) {
      c.accent = '#' + String(ac).toUpperCase();
      c.accent2 = ac2 ? '#' + String(ac2).toUpperCase() : harmonize(c.accent);
    }
    applyColors();
  }
  // 本日の流れ = 再生対象の並び(ONのユニット+デモ差し込み)
  function flowIds() {
    const c = state.config;
    return c.order.filter(id => {
      if (id.charAt(0) === '~') return c.demos[id.slice(1)] != null;
      const m = modById[id];
      return m && m.slides && c.modules[id].on;
    });
  }
  function currentSpec() {
    const c = state.config;
    const opts = [];
    if (c.covers === false) opts.push({ opt: 'nocover' });
    if (c.sums === false) opts.push({ opt: 'nosum' });
    return window.DECKSPEC.buildSpec(opts.concat(flowIds().map(id => {
      if (id.charAt(0) !== '~') {
        const ent = { unit: id, level: c.modules[id].level };
        if (c.modules[id].cover != null) ent.cover = c.modules[id].cover;
        if (c.modules[id].sum != null) ent.sum = c.modules[id].sum;
        return ent;
      }
      const d = c.demos[id.slice(1)] || {};
      if (d.ti) { const e2 = { lect: d.l || '' }; if (d.t) e2.sub = d.t; return e2; }
      if (d.ag) return { agenda: d.l || 'アジェンダ' };
      if (d.s) return d.t ? { section: d.l || '', lead: d.t } : { section: d.l || '' };
      return { demo: d.t || '', label: d.l || 'デモ' };
    })));
  }
  function applyColors() {
    document.documentElement.style.setProperty('--accent', state.config.accent);
    document.documentElement.style.setProperty('--accent2', state.config.accent2);
  }

  /* ---------- スライド可視判定・プレイリスト ---------- */
  // タイトルが「まとめ」で始まるスライド(83/102ユニットの規約)を判定
  function isSummarySlide(sl) {
    const t = sl.title;
    const s2 = typeof t === 'string' ? t : (t && (t[1] || t[2] || t[3])) || '';
    return String(s2).indexOf('まとめ') === 0;
  }
  // ユニット扉/まとめの表示: ユニット単位のオーバーライドが無ければ全体設定に従う
  function coverOn(id) {
    const v = state.config.modules[id].cover;
    return v == null ? state.config.covers !== false : v;
  }
  function sumOn(id) {
    const v = state.config.modules[id].sum;
    return v == null ? state.config.sums !== false : v;
  }
  function visibleSlides(m) {
    const lvl = state.config.modules[m.id].level;
    return (m.slides || []).filter(sl => lvl >= (sl.minLevel || 1) && lvl <= (sl.maxLevel || 3)
      && (sumOn(m.id) || !isSummarySlide(sl)));
  }
  function buildPlaylist() {
    // 単独再生モード: そのユニットだけのプレイリスト(ON/OFFに関わらず再生できる)
    if (state.solo) {
      const m = modById[state.solo];
      state.playlist = (m && m.slides)
        ? [...(coverOn(m.id) ? [{ mid: m.id, sid: '__cover' }] : []),
           ...visibleSlides(m).map(sl => ({ mid: m.id, sid: sl.id }))]
        : [];
      return;
    }
    const list = [];
    state.config.order.forEach(id => {
      if (id.charAt(0) === '~') {
        if (state.config.demos[id.slice(1)] != null) list.push({ demo: id.slice(1) });
        return;
      }
      const m = modById[id];
      if (!m || !m.slides || !state.config.modules[id].on) return;
      if (coverOn(m.id)) list.push({ mid: m.id, sid: '__cover' });
      visibleSlides(m).forEach(sl => list.push({ mid: m.id, sid: sl.id }));
    });
    state.playlist = list;
  }

  /* ============================================================
     配色: メイン色からサブ色を自動決定
     プリセットは手選定ペア、自由色はスプリットコンプリメンタリー
     (150°回転・濁る黄土域を回避・白背景で読める明度に調整)
     ============================================================ */
  const MAIN_SWATCHES = ['#7724EB', '#2563EB', '#0E7490', '#E11D48', '#EA580C'];
  const SUB_SWATCHES = ['#0F766E', '#D97706', '#2563EB', '#DB2777', '#64748B'];
  const CURATED_PAIRS = {
    '#7724EB': '#0F766E', // 紫 → ティール
    '#2563EB': '#D97706', // 青 → アンバー
    '#0E7490': '#DB2777', // 青緑 → ローズ
    '#E11D48': '#0F766E', // ローズ → ティール
    '#EA580C': '#6D28D9', // オレンジ → バイオレット
  };
  function hexToHsl(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return { h: 0, s: 0, l };
    const d = mx - mn;
    const s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s, l };
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const f = nn => {
      const k = (nn + h / 30) % 12;
      const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(c * 255).toString(16).padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  }
  function harmonize(mainHex) {
    const key = Object.keys(CURATED_PAIRS).find(k => k.toLowerCase() === mainHex.toLowerCase());
    if (key) return CURATED_PAIRS[key];
    const { h, s, l } = hexToHsl(mainHex);
    // スプリットコンプリメンタリー候補から、濁りやすい黄土域(40〜95°)を避けて選ぶ
    const cands = [h + 150, h + 210, h + 240, h + 120, h + 180];
    let h2 = cands.find(x => { const hh = ((x % 360) + 360) % 360; return hh < 40 || hh > 95; });
    if (h2 == null) h2 = h + 180;
    const s2 = Math.min(Math.max(s * 0.8, .40), .75);
    const l2 = Math.min(Math.max(l, .30), .40); // 白背景で文字として読める濃さ
    return hslToHex(h2, s2, l2);
  }

  function renderAdmin() {
    state.screen = 'admin';
    document.body.className = 'admin';
    buildPlaylist();
    const c = state.config;
    const total = state.playlist.length;

    const swBtns = (list, cur, key) => list.map(col =>
      `<button class="sw ${cur.toLowerCase() === col.toLowerCase() ? 'active' : ''}" data-${key}="${col}" style="background:${col}" title="${col}"></button>`).join('') +
      `<input type="color" value="${cur}" data-${key}-input title="自由に選ぶ">`;

    // 本日の流れ(ONのユニット+デモ差し込みを再生順に。ドラッグで入れ替え)
    const flow = flowIds();
    // 行間の挿入ゾーン(ホバーで出現): その位置に区切り・扉を直接挟む
    const insZone = pos => `<div class="ins-zone"><div class="ins-in">
      <button data-insdemo="${pos}" title="ここに区切り(デモ・休憩など)を挟む">+ 区切り</button>
      <button data-insgate="${pos}" title="ここに扉(セクション表紙)を挟む">+ 扉</button>
    </div></div>`;
    const rowHtml = flow.map((id, i) => {
      if (id.charAt(0) === '~') {
        const k = id.slice(1);
        const d = c.demos[k] || {};
        if (d.ti) {
          return `<div class="ord-row" draggable="true" data-ord="${esc(id)}">
            <span class="ord-grip" title="ドラッグで並び替え">⠿</span>
            <span class="ord-n">${i + 1}</span>
            <span class="gate-tag">タイトル</span>
            <input class="demo-text" data-demolabel="${esc(k)}" value="${esc(d.l || '')}" placeholder="レクチャーのタイトル">
            <input class="demo-text gate-lead" data-demo="${esc(k)}" value="${esc(d.t || '')}" placeholder="サブタイトル(任意)">
            <span class="cnt">1枚</span>
            <button class="mini" data-deldemo="${esc(k)}" title="このタイトルを外す">✕</button>
          </div>`;
        }
        if (d.ag) {
          return `<div class="ord-row" draggable="true" data-ord="${esc(id)}">
            <span class="ord-grip" title="ドラッグで並び替え">⠿</span>
            <span class="ord-n">${i + 1}</span>
            <span class="gate-tag">アジェンダ</span>
            <input class="demo-text" data-demolabel="${esc(k)}" value="${esc(d.l || 'アジェンダ')}" placeholder="ページ見出し">
            <span class="ag-hint">内容は流れの扉(無ければユニット名)から自動</span>
            <span class="cnt">1枚</span>
            <button class="mini" data-deldemo="${esc(k)}" title="このアジェンダを外す">✕</button>
          </div>`;
        }
        if (d.s) {
          return `<div class="ord-row" draggable="true" data-ord="${esc(id)}">
            <span class="ord-grip" title="ドラッグで並び替え">⠿</span>
            <span class="ord-n">${i + 1}</span>
            <span class="gate-tag">扉</span>
            <input class="demo-text" data-demolabel="${esc(k)}" value="${esc(d.l || '')}" placeholder="セクション名(大きく映る。例: AIの基礎)">
            <input class="demo-text gate-lead" data-demo="${esc(k)}" value="${esc(d.t || '')}" placeholder="ひと言(任意)">
            <span class="cnt">1枚</span>
            <button class="mini" data-deldemo="${esc(k)}" title="この扉を外す">✕</button>
          </div>`;
        }
        return `<div class="ord-row" draggable="true" data-ord="${esc(id)}">
          <span class="ord-grip" title="ドラッグで並び替え">⠿</span>
          <span class="ord-n">${i + 1}</span>
          <input class="demo-label" data-demolabel="${esc(k)}" value="${esc(d.l || 'デモ')}" title="大きく映る文字(デモ・休憩・ワークなど)">
          <input class="demo-text" data-demo="${esc(k)}" value="${esc(d.t || '')}" placeholder="ひと言説明(スライドの下段に表示。空でも可)">
          <span class="cnt">1枚</span>
          <button class="mini" data-deldemo="${esc(k)}" title="この区切りを外す">✕</button>
        </div>`;
      }
      const m = modById[id];
      const hasSum = (m.slides || []).some(isSummarySlide);
      return `<div class="ord-row" draggable="true" data-ord="${esc(id)}">
        <span class="ord-grip" title="ドラッグで並び替え">⠿</span>
        <span class="ord-n">${i + 1}</span>
        <span class="ord-nm pv-link" data-preview="${esc(id)}" title="クリックでスライドを確認">${esc(m.name)}</span>
        <button class="row-tgl ${coverOn(id) ? 'on' : ''}" data-tglcover="${esc(id)}" title="このユニットの扉(タイトルスライド)を含めるか">扉</button>
        ${hasSum ? `<button class="row-tgl ${sumOn(id) ? 'on' : ''}" data-tglsum="${esc(id)}" title="このユニットのまとめスライドを含めるか">まとめ</button>` : ''}
        <span class="cnt">${(coverOn(id) ? 1 : 0) + visibleSlides(m).length}枚</span>
        <button class="mini" data-remunit="${esc(id)}" title="このユニットを流れから外す(下の一覧でONにすれば戻せる)">✕</button>
      </div>`;
    });
    const ordRows = rowHtml.length
      ? rowHtml.map((r, i) => insZone(i) + r).join('') + insZone(flow.length)
      : '<div class="ord-empty">ONにしたユニットが、ここに再生順で並びます</div>';

    // この構成を研修者自身が予習するための導線(学習面のページへ。デモは含めない)
    const flowUnits = flow.filter(id => id.charAt(0) !== '~');
    const prepRow = flowUnits.length ? `<div class="prep-row"><span>この構成で予習:</span>
      <a class="btn-text sm" href="textbook.html#seq=${flowUnits.join(',')}">教科書を順に読む</a>
      <a class="btn-text sm" href="podcast.html#list=${flowUnits.join(',')}">Podcastで連続再生</a></div>` : '';

    // 授業後の資料配布: いまの流れを1スライド=1ページのPDFに(ブラウザの「PDFに保存」)
    const printRow = total ? `<div class="prep-row"><span>配布資料:</span>
      <button class="btn-text sm" data-print title="いまの流れを1スライド1ページのPDFに書き出す(授業後の資料配布用)">スライドをPDFに書き出す</button></div>` : '';

    // 保存済みプリセット(ローカル保存。URLの #deck=ID で開ける)
    const specCount = spec => {
      const ents = String(spec || '').split(',').filter(Boolean);
      const units = ents.filter(e => /^[A-Za-z0-9]/.test(e)).length;
      const fillers = ents.filter(e => "~^*'".includes(e.charAt(0))).length;
      return `${units}ユニット${fillers ? ` +区切り・扉${fillers}` : ''}`;
    };
    const presets = loadPresets();
    const active = presets.find(x => x.id === c.activePreset) || null;
    const presetSection = `
      <div class="adm-sec-h"><h3>プリセット</h3><span class="sub">保存した構成は、投影・教科書・PodcastのURLで開ける(共有可) — 呼び出し中の変更は自動保存・名前はクリックで編集</span></div>
      <div class="adm-section">
        <div style="display:flex;align-items:center;gap:10px;margin:2px 0 ${presets.length ? '10px' : '4px'};flex-wrap:wrap">
          <button class="btn-text" data-newset title="「本日の流れ」を空にして、まっさらから組み始める(保存済みプリセットは消えない)">+ 新規作成</button>
          ${active ? `
          <button class="btn-text" data-savepreset title="いまの構成を別のプリセットとして保存(新しいURLになる)">別名で保存</button>
          <span class="preset-editing">編集中: ${esc(active.name)} — 変更は自動保存</span>` : `
          <button class="btn-text" data-savepreset title="いまの「本日の流れ」(並び・レベル・色)をプリセットとして保存">いまの構成を保存</button>`}
        </div>
        ${presets.length ? presets.map(p => `
        <div class="ord-row preset-row${active && p.id === active.id ? ' editing' : ''}" style="cursor:default">
          <input class="pname" data-pname="${esc(p.id)}" value="${esc(p.name)}" title="クリックして名前を変更">
          <span class="cnt">${specCount(p.spec)}</span>
          ${active && p.id === active.id
            ? '<span class="chip editing-chip">編集中</span>'
            : `<button class="btn-text sm" data-papply="${esc(p.id)}" title="このプリセットを「本日の流れ」に呼び出す">呼び出す</button>`}
          <span class="url-group"><span class="lbl">別タブで開く:</span>
            <a class="btn-text sm" href="${deckUrl('lecture', p.id)}" target="_blank" rel="noopener" title="投影(スライド)を開く">投影</a>
            <a class="btn-text sm" href="${deckUrl('text', p.id)}" target="_blank" rel="noopener" title="教科書をセット順で通し読み">教科書</a>
            <a class="btn-text sm" href="${deckUrl('podcast', p.id)}" target="_blank" rel="noopener" title="Podcastをセット構成で連続再生">Podcast</a>
          </span>
          <button class="mini" data-pdel="${esc(p.id)}" title="このプリセットを削除(共有URLも無効になる)">✕</button>
        </div>`).join('') : '<div class="ord-empty">まだプリセットがありません。下の「本日の流れ」を組んでから「いまの構成を保存」を押してください</div>'}
      </div>`;

    const genreSections = D.genres.map(g => {
      const rows = modules.filter(m => m.genre === g).map(m => {
        const cm = c.modules[m.id];
        const built = !!m.slides;
        const customN = built ? m.slides.reduce((a, sl) =>
          a + ((JSON.stringify(sl.body) || '').match(/"kind":\s*"custom"/g) || []).length, 0) : 0;
        // レベル分け廃止後は単一レベルが基本 — 複数レベルを持つ場合のみ切替ボタンを出す
        const lvBtns = (m.levels || [1]).length > 1 ? [1, 2, 3].map(l => {
          const has = (m.levels || [1]).includes(l);
          return `<button data-lv="${l}" data-mod="${m.id}" ${has && built ? '' : 'disabled'} class="${cm.level === l && has && built ? 'on' : ''}">L${l}</button>`;
        }).join('') : '';
        const chips =
          (m.phase === 2 ? '<span class="chip p2">第2期</span>' : '') +
          (m.phase === 3 ? '<span class="chip p3">第3期</span>' : '') +
          (customN ? `<span class="chip upd">職人待ち${customN}</span>` : '') +
          (m.update === '毎回' || m.update === '高' ? `<span class="chip upd">更新: ${esc(m.update)}</span>` : '');
        return `
        <div class="mod-row ${built ? (cm.on ? '' : 'off') : 'unbuilt'}">
          <input type="checkbox" data-on="${m.id}" ${cm.on ? 'checked' : ''} ${built ? '' : 'disabled'}>
          <span class="mod-name${built ? ' pv-link' : ''}"${built ? ` data-preview="${m.id}" title="クリックでスライドを確認"` : ''}><span class="nm">${esc(m.name)}</span><span class="ld">${esc(m.lead)}</span></span>
          ${chips}
          ${built ? `<span class="cnt">${(coverOn(m.id) ? 1 : 0) + visibleSlides(m).length}枚</span>` : '<span class="chip">未作成</span>'}
          <span class="lv-seg">${lvBtns}</span>
          ${built ? `<button class="mini" data-play="${m.id}" title="このモジュールから再生">▶</button>` : ''}
        </div>`;
      }).join('');
      return `<div class="adm-sec-h"><h3>${esc(g)}</h3></div><div class="adm-section list">${rows}</div>`;
    }).join('');

    app.innerHTML = `
      <div class="adm-top"><div class="in">
        <span class="wordmark"><span class="mk"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10v17l-5-3.8-5 3.8z" fill="#fff"/></svg></span><span class="wm-tag">研修セット作成</span></span>
        <span class="sp"></span>
        <a class="home-icon" href="./" aria-label="ホームへ戻る" title="ホームへ戻る">${window.ICON ? window.ICON('home') : ''}</a>
      </div></div>
      <div class="adm">
        <div class="adm-greet">
          <h1>研修セットをつくる</h1>
          <p>ユニットを選んで順番を組めば、今日の投影セットになります。構成と色はこのブラウザに保存されます。</p>
          <p class="keys">再生中のキー: ← → 移動 / ↑ ↓ ユニット単位でジャンプ(飛ばす時) / M メニュー / N ノート / P 音声 / S 速度 / B ブラックアウト / F 全画面 / Esc 終了</p>
        </div>
        <div class="adm-sec-h"><h3>投影の配色</h3><span class="sub">有彩色は最大2色 — メインを選ぶとサブは自動で相性色に</span></div>
        <div class="adm-section">
          <div class="accent-row"><span class="lbl">メイン</span>${swBtns(MAIN_SWATCHES, c.accent, 'main')}
          <span class="lbl" style="margin-left:18px">サブ</span>${swBtns(SUB_SWATCHES, c.accent2, 'sub')}</div>
        </div>
        ${presetSection}
        <div class="adm-sec-h"><h3>本日の流れ</h3><span class="sub">再生順 — 行間にマウスを乗せると、区切り・扉をその位置に挟める</span></div>
        <div class="adm-section">
          <div style="display:flex;align-items:center;gap:10px;margin:2px 0 10px;flex-wrap:wrap">
            <button class="btn-text tgl ${c.covers !== false ? 'on' : ''}" data-tglcovers title="各ユニット先頭のタイトルスライドを含めるか(一括。行ごとの設定もこの状態にリセット)">ユニット扉 ${c.covers !== false ? 'ON' : 'OFF'}</button>
            <button class="btn-text tgl ${c.sums !== false ? 'on' : ''}" data-tglsums title="タイトルが「まとめ」で始まるスライドを含めるか(一括。行ごとの設定もこの状態にリセット)">まとめ ${c.sums !== false ? 'ON' : 'OFF'}</button>
            <button class="btn-text" data-addtitle title="レクチャー全体のタイトルページ(センター寄せ)を先頭に追加">+ タイトル</button>
            <button class="btn-text" data-addagenda title="アジェンダページを先頭(タイトルの次)に追加。内容は流れの扉から自動生成">+ アジェンダ</button>
          </div>
        ${ordRows}
        ${prepRow}${printRow}</div>
        ${genreSections}
        <div class="adm-foot">
          <span class="stats">選択中 <b>${total}</b> 枚(表紙込み)</span>
          <button class="go" data-start>▶ プレゼン開始</button>
        </div>
      </div>`;

    // events
    // 新規作成: 「本日の流れ」を空にしてまっさらから(保存済みプリセットには触れない)
    const nsBtn = app.querySelector('[data-newset]');
    if (nsBtn) nsBtn.onclick = () => {
      if (flow.length && !confirm('「本日の流れ」を空にして、新しいセットを組み始めます。\n保存済みプリセットは消えません。よろしいですか?')) return;
      modules.forEach(m => {
        c.modules[m.id].on = false;
        delete c.modules[m.id].cover;
        delete c.modules[m.id].sum;
      });
      c.demos = {};
      c.activePreset = null;
      c.covers = true;
      c.sums = true;
      saveConfig(); renderAdmin();
    };
    // 別名で保存 / いまの構成を保存: 新しいGUIDでプリセットを作る
    // (呼び出し中プリセットへの反映はsyncActivePresetが随時行うため「上書き保存」は廃止)
    const spBtn = app.querySelector('[data-savepreset]');
    if (spBtn) spBtn.onclick = () => {
      const spec = currentSpec();
      if (!spec) { spBtn.textContent = 'ONのユニットがありません'; return; }
      const presets = loadPresets();
      const id = genPresetId();
      const d = new Date();
      presets.unshift({
        id,
        name: `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} のセット`,
        spec, ac: c.accent.slice(1), ac2: c.accent2.slice(1), at: d.toISOString(),
      });
      savePresets(presets);
      if (window.DECKSTORE) window.DECKSTORE.save(presets[0]); // 共有用の写しをFirestoreへ
      c.activePreset = id;
      saveConfig();
      renderAdmin();
      toast('保存しました。名前を付けて、投影・教科書・PodcastのURLで共有できます');
      const inp = app.querySelector('input.pname');
      if (inp) inp.focus();
    };
    // プリセット行の操作
    app.querySelectorAll('[data-papply]').forEach(el => el.onclick = () => {
      const p = loadPresets().find(x => x.id === el.dataset.papply);
      if (p) { applyDeck(p.spec, p.ac, p.ac2); c.activePreset = p.id; saveConfig(); renderAdmin(); }
    });
    app.querySelectorAll('[data-pdel]').forEach(el => el.onclick = () => {
      const p = loadPresets().find(x => x.id === el.dataset.pdel);
      const name = p && p.name ? `「${p.name}」` : 'このプリセット';
      if (!confirm(`${name}を削除します。\n発行済みの共有URL(投影・教科書・Podcast)も開けなくなります。よろしいですか?`)) return;
      savePresets(loadPresets().filter(x => x.id !== el.dataset.pdel));
      if (window.DECKSTORE) window.DECKSTORE.remove(el.dataset.pdel);
      if (c.activePreset === el.dataset.pdel) { c.activePreset = null; saveConfig(); }
      renderAdmin();
    });
    // プリセット名のその場編集(入力のたび保存。IDとURLは変わらない。Firestoreへは600ms待って反映)
    app.querySelectorAll('input[data-pname]').forEach(el => {
      let t = null;
      el.oninput = () => {
        const presets = loadPresets();
        const p = presets.find(x => x.id === el.dataset.pname);
        if (p) { p.name = el.value; savePresets(presets); savedBlip(); }
        clearTimeout(t);
        t = setTimeout(() => { if (window.DECKSTORE) window.DECKSTORE.rename(el.dataset.pname, el.value); }, 600);
      };
    });
    // 差し込みスライド(デモ・休憩・扉・タイトル): 追加・編集・削除
    // pos=流れの中の挿入位置(flow[pos]の直前。flow.length=末尾)
    const insertFiller = (kind, pos) => {
      const k = genPresetId();
      c.demos[k] = kind === 'title' ? { ti: true, l: '', t: '' }
        : kind === 'agenda' ? { ag: true, l: 'アジェンダ', t: '' }
        : kind === 'gate' ? { s: true, l: '', t: '' }
        : { l: 'デモ', t: '' };
      const ref = flow[pos];
      if (ref) c.order.splice(c.order.indexOf(ref), 0, '~' + k);
      else {
        const last = flow[flow.length - 1];
        if (last) c.order.splice(c.order.indexOf(last) + 1, 0, '~' + k);
        else c.order.unshift('~' + k);
      }
      saveConfig(); renderAdmin();
      const inp = app.querySelector(`input[data-demolabel="${k}"]`);
      if (inp) { inp.focus(); if (kind === 'demo') inp.select(); }
    };
    app.querySelectorAll('[data-insdemo]').forEach(el => el.onclick = () => insertFiller('demo', +el.dataset.insdemo));
    app.querySelectorAll('[data-insgate]').forEach(el => el.onclick = () => insertFiller('gate', +el.dataset.insgate));
    // タイトル=先頭、アジェンダ=先頭のタイトルの次(どちらも冒頭にしか置かないため上部ボタン)
    const tiBtn = app.querySelector('[data-addtitle]');
    if (tiBtn) tiBtn.onclick = () => insertFiller('title', 0);
    const agBtn2 = app.querySelector('[data-addagenda]');
    if (agBtn2) agBtn2.onclick = () => {
      const firstIsTitle = flow.length && flow[0].charAt(0) === '~' && (c.demos[flow[0].slice(1)] || {}).ti;
      insertFiller('agenda', firstIsTitle ? 1 : 0);
    };
    const prBtn = app.querySelector('[data-print]');
    if (prBtn) prBtn.onclick = () => renderPrint();
    // ユニット扉/まとめ: 一括トグルは行ごとのオーバーライドもリセットする(予測できる状態に揃える)
    const tc = app.querySelector('[data-tglcovers]');
    if (tc) tc.onclick = () => {
      c.covers = c.covers === false;
      modules.forEach(m => delete c.modules[m.id].cover);
      saveConfig(); renderAdmin();
    };
    const ts = app.querySelector('[data-tglsums]');
    if (ts) ts.onclick = () => {
      c.sums = c.sums === false;
      modules.forEach(m => delete c.modules[m.id].sum);
      saveConfig(); renderAdmin();
    };
    // 行ごとの扉/まとめトグル。全体設定と同じ状態に戻したらオーバーライドを消す
    app.querySelectorAll('[data-tglcover]').forEach(el => el.onclick = () => {
      const id = el.dataset.tglcover;
      const next = !coverOn(id);
      if (next === (c.covers !== false)) delete c.modules[id].cover;
      else c.modules[id].cover = next;
      saveConfig(); renderAdmin();
    });
    app.querySelectorAll('[data-tglsum]').forEach(el => el.onclick = () => {
      const id = el.dataset.tglsum;
      const next = !sumOn(id);
      if (next === (c.sums !== false)) delete c.modules[id].sum;
      else c.modules[id].sum = next;
      saveConfig(); renderAdmin();
    });
    app.querySelectorAll('input[data-demo], input[data-demolabel]').forEach(el => {
      el.oninput = () => {
        const k = el.dataset.demo || el.dataset.demolabel;
        const d = c.demos[k] || (c.demos[k] = { l: 'デモ', t: '' });
        if (el.dataset.demo) d.t = el.value;
        else d.l = el.value;
        saveConfig();
      };
      // 行がdraggableのため、入力操作中はドラッグを切る(文字選択と競合する)
      el.addEventListener('pointerdown', () => { el.closest('.ord-row').draggable = false; });
      el.addEventListener('blur', () => { el.closest('.ord-row').draggable = true; });
    });
    app.querySelectorAll('[data-deldemo]').forEach(el => el.onclick = () => {
      delete c.demos[el.dataset.deldemo];
      const i = c.order.indexOf('~' + el.dataset.deldemo);
      if (i >= 0) c.order.splice(i, 1);
      saveConfig(); renderAdmin();
    });
    // 流れのユニット行の✕ = OFFにする(ジャンル一覧のチェックと同じ状態。ONにすれば元の位置に戻る)
    app.querySelectorAll('[data-remunit]').forEach(el => el.onclick = () => {
      c.modules[el.dataset.remunit].on = false; saveConfig(); renderAdmin();
    });
    app.querySelectorAll('[data-on]').forEach(el => el.onchange = () => {
      c.modules[el.dataset.on].on = el.checked; saveConfig(); renderAdmin();
    });
    app.querySelectorAll('[data-lv]').forEach(el => el.onclick = () => {
      c.modules[el.dataset.mod].level = +el.dataset.lv; saveConfig(); renderAdmin();
    });
    app.querySelectorAll('[data-play]').forEach(el => el.onclick = () => startShow(el.dataset.play, true));
    app.querySelectorAll('[data-preview]').forEach(el => el.onclick = () => openPreview(el.dataset.preview));
    // ドラッグ&ドロップで並び替え
    let dragId = null;
    app.querySelectorAll('.ord-row[data-ord]').forEach(row => {
      row.addEventListener('dragstart', e => {
        dragId = row.dataset.ord;
        row.classList.add('dragging');
        // ドラッグ中は行間の挿入ゾーンを無効化(透明の帯がドロップ判定を遮るため)
        document.body.classList.add('row-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', dragId); } catch (err) {}
      });
      row.addEventListener('dragend', () => {
        dragId = null;
        document.body.classList.remove('row-dragging');
        app.querySelectorAll('.ord-row').forEach(r => r.classList.remove('dragging', 'drop-above', 'drop-below'));
      });
      row.addEventListener('dragover', e => {
        if (!dragId || row.dataset.ord === dragId) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const r = row.getBoundingClientRect();
        const before = (e.clientY - r.top) < r.height / 2;
        row.classList.toggle('drop-above', before);
        row.classList.toggle('drop-below', !before);
      });
      row.addEventListener('dragleave', () => row.classList.remove('drop-above', 'drop-below'));
      row.addEventListener('drop', e => {
        e.preventDefault();
        if (!dragId || row.dataset.ord === dragId) return;
        const r = row.getBoundingClientRect();
        const before = (e.clientY - r.top) < r.height / 2;
        const ord = c.order;
        ord.splice(ord.indexOf(dragId), 1);
        const ti = ord.indexOf(row.dataset.ord);
        ord.splice(before ? ti : ti + 1, 0, dragId);
        dragId = null;
        // 再描画で元の行が消えるとdragendが飛ばないことがあるため、ここでも解除
        document.body.classList.remove('row-dragging');
        saveConfig(); renderAdmin();
      });
    });
    app.querySelector('[data-start]').onclick = () => startShow();
    // メインを選ぶとサブは自動で相性の良い色に(サブの手動変更も可)
    app.querySelectorAll('[data-main]').forEach(el => el.onclick = () => {
      c.accent = el.dataset.main; c.accent2 = harmonize(c.accent);
      applyColors(); saveConfig(); renderAdmin();
    });
    app.querySelectorAll('[data-sub]').forEach(el => el.onclick = () => { c.accent2 = el.dataset.sub; applyColors(); saveConfig(); renderAdmin(); });
    const mi = app.querySelector('[data-main-input]');
    if (mi) {
      mi.oninput = () => { c.accent = mi.value; c.accent2 = harmonize(mi.value); applyColors(); saveConfig(); };
      mi.onchange = () => renderAdmin();
    }
    const si = app.querySelector('[data-sub-input]');
    if (si) {
      si.oninput = () => { c.accent2 = si.value; applyColors(); saveConfig(); };
      si.onchange = () => renderAdmin();
    }
  }

  /* ============================================================
     プレゼンタ
     ============================================================ */
  /* ============================================================
     スライドプレビュー(右ドロワー・小さめ): モジュール名クリックで
     そのユニットの全スライドを縮小表示して内容をざっと確認する
     ============================================================ */
  function closePreview() {
    const el = document.getElementById('preview');
    if (el) el.remove();
  }
  function openPreview(mid) {
    closePreview();
    const m = modById[mid];
    if (!m || !m.slides) return;
    const lvl = state.config.modules[mid].level;
    const slides = [
      ...(coverOn(mid) ? [coverHTML(m)] : []),
      ...visibleSlides(m).map(sl => slideHTML(m, sl, lvl)),
    ];
    const pv = document.createElement('div');
    pv.id = 'preview';
    pv.innerHTML = `
      <div class="pv-head"><span class="pv-name">${esc(m.name)}</span><span class="pv-cnt">${slides.length}枚</span>
        <button class="mini" data-pvclose title="閉じる (Esc)">✕</button></div>
      <div class="pv-body">${slides.map(h => `<div class="pv-slide">${h}</div>`).join('')}</div>`;
    document.body.appendChild(pv);
    pv.querySelectorAll('[data-minlv], [data-maxlv]').forEach(el => {
      const lo = +(el.dataset.minlv || 1), hi = +(el.dataset.maxlv || 3);
      if (lvl < lo || lvl > hi) el.style.display = 'none';
    });
    const onKey = ev => { if (ev.key === 'Escape') { closePreview(); document.removeEventListener('keydown', onKey); } };
    document.addEventListener('keydown', onKey);
    pv.querySelector('[data-pvclose]').onclick = () => { closePreview(); document.removeEventListener('keydown', onKey); };
    requestAnimationFrame(() => pv.classList.add('open'));
  }

  function startShow(fromMid, solo) {
    closePreview();
    state.solo = solo ? fromMid : null;
    buildPlaylist();
    if (!state.playlist.length) { alert('再生できるユニットがありません'); return; }
    state.pos = 0;
    if (fromMid && !solo) {
      const i = state.playlist.findIndex(e => e.mid === fromMid);
      if (i >= 0) state.pos = i;
    }
    state.screen = 'show';
    document.body.className = solo ? 'present watch-only' : 'present';
    app.innerHTML = `
      <div id="stage"><div id="deck"></div></div>
      <div id="progress"></div>
      <div id="blackout"></div>
      <div id="hud"></div>
      <div id="notebar"></div>
      <div id="watchcaption"></div>
      <audio id="narrator"></audio>`;
    fit();
    renderSlide();
  }
  function exitShow() {
    state.solo = null;
    state.narrate = false;
    const na = document.getElementById('narrator');
    if (na) na.pause();
    document.body.classList.remove('navvis');
    renderAdmin();
  }

  /* ============================================================
     配布資料PDF: 本日の流れの全スライドを1枚=1ページで縦に並べ、
     ブラウザの印刷ダイアログ「PDFに保存」で書き出す(授業後の資料配布用)
     ============================================================ */
  function renderPrint() {
    closePreview();
    buildPlaylist();
    if (!state.playlist.length) { alert('PDFにできるスライドがありません(ユニットをONにしてください)'); return false; }
    state.screen = 'print';
    document.body.className = 'printview';
    const prevTitle = document.title;
    // PDFのファイル名はページタイトルになる
    const active = loadPresets().find(x => x.id === state.config.activePreset);
    const d = new Date();
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    document.title = `${active ? active.name : '研修セット'} 配布資料 ${ymd}`;
    const pages = state.playlist.map(e => {
      let html, lvl = 1;
      if (e.demo != null) {
        const dm = state.config.demos[e.demo] || {};
        if (dm.ti) html = lectHTML(dm.l || '', dm.t);
        else if (dm.ag) html = agendaHTML(dm.l || 'アジェンダ');
        else if (dm.s) html = sectionHTML(dm.l || '', dm.t);
        else html = demoHTML(dm.l || 'デモ', dm.t || '');
      } else {
        const m = modById[e.mid];
        lvl = state.config.modules[m.id].level;
        html = e.sid === '__cover' ? coverHTML(m) : slideHTML(m, m.slides.find(s => s.id === e.sid), lvl);
      }
      return `<div class="pslide" data-lvl="${lvl}">${html}</div>`;
    });
    app.innerHTML = `
      <div class="print-topbar">
        <button class="btn-text" data-backadmin>← 戻る</button>
        <span class="pt-info">全${pages.length}ページ — 印刷ダイアログで送信先を「PDFに保存」にするとダウンロードできます</span>
        <button class="btn-text btn-go" data-doprint>PDFに保存</button>
      </div>
      <div id="printdeck">${pages.join('')}</div>`;
    // 投影と同じ後処理: レベル出し分け・出典行の収まり調整
    app.querySelectorAll('.pslide').forEach(ps => {
      const lvl = +ps.dataset.lvl || 1;
      ps.querySelectorAll('[data-minlv], [data-maxlv]').forEach(el => {
        const lo = +(el.dataset.minlv || 1), hi = +(el.dataset.maxlv || 3);
        if (lvl < lo || lvl > hi) el.style.display = 'none';
      });
      adjustFooter(ps.querySelector('.slide'));
    });
    app.querySelector('[data-doprint]').onclick = () => window.print();
    app.querySelector('[data-backadmin]').onclick = () => { document.title = prevTitle; renderAdmin(); };
    scrollTo(0, 0);
    return true;
  }

  /* ---- 自動ナレーション(Pキー) — 音声が生成済みのユニットで、再生終了で次のスライドへ ---- */
  function narrationSrc() {
    const e = state.playlist[state.pos];
    if (!e || e.demo != null) return null;
    const root = (window.SITE && window.SITE.content && window.SITE.content.audioRoot) || 'out/audio';
    return `${root}/${e.mid}/${e.sid === '__cover' ? 'cover' : e.sid}.mp3`;
  }
  const NAR_SPEEDS = [1, 1.1, 1.25, 1.5];
  function narSpeed() { return +(localStorage.getItem('narSpeed') || 1) || 1; }
  function cycleNarSpeed() {
    const cur = narSpeed();
    const next = NAR_SPEEDS[(NAR_SPEEDS.indexOf(cur) + 1) % NAR_SPEEDS.length] || 1;
    localStorage.setItem('narSpeed', next);
    const na = document.getElementById('narrator');
    if (na) na.playbackRate = next;
    toast(`再生速度 ${next}x(Sキーで切替)`);
  }
  function playNarration() {
    const na = document.getElementById('narrator');
    if (!na || !state.narrate) return;
    const src = narrationSrc();
    if (!src) { state.narrate = false; return; }
    na.src = src;
    na.playbackRate = narSpeed();
    na.onended = () => {
      if (!state.narrate) return;
      if (state.pos < state.playlist.length - 1) go(1); // renderSlide経由で次の音声が再生される
      else state.narrate = false;
    };
    na.onerror = () => { toast('この枚の音声は未生成です(Pで解除)'); };
    na.play().catch(() => { toast('もう一度 P を押すと再生します'); state.narrate = false; });
  }
  function toggleNarrate() {
    state.narrate = !state.narrate;
    const na = document.getElementById('narrator');
    if (state.narrate) { toast('自動ナレーション ON'); playNarration(); }
    else { if (na) na.pause(); toast('自動ナレーション OFF'); }
  }
  /* ---- 出典行の自動調整: asOfとの重なり回避+折り返し時は縮小し、キーメッセージを持ち上げる ---- */
  function adjustFooter(sec) {
    if (!sec) return;
    const src = sec.querySelector('.s-src');
    if (!src) return;
    const asof = sec.querySelector('.s-asof');
    if (asof) src.style.paddingRight = (asof.offsetWidth + 28) + 'px';
    // 1行(約20px)に収まるまで字を縮める(下限10.5px)
    src.style.fontSize = '';
    let fs = 13;
    while (src.offsetHeight > 22 && fs > 10.5) {
      fs -= 0.5;
      src.style.fontSize = fs + 'px';
    }
    // それでも複数行なら、キーメッセージを出典の高さぶん持ち上げる
    const pt = sec.querySelector('.s-point');
    if (pt) {
      if (src.offsetHeight > 22) pt.style.bottom = (18 + src.offsetHeight + 8) + 'px';
      else pt.style.bottom = '';
    }
  }

  /* ---- 視聴モードのタッチUI(学習者向け。キーボード不要で回せる) ---- */
  let watchControlsTimer = null;
  function revealWatchControls() {
    if (!document.body.classList.contains('watch-only')) return;
    document.body.classList.add('watch-controls-visible');
    clearTimeout(watchControlsTimer);
    watchControlsTimer = setTimeout(() => {
      document.body.classList.remove('watch-controls-visible');
    }, 2200);
  }
  function buildWatchUI(mid) {
    const bar = document.createElement('div');
    bar.id = 'watchbar';
    const ico = (name) => window.ICON ? window.ICON(name, 'ic') : '';
    const btn = (icon, title, text) => {
      const b = document.createElement('button');
      b.innerHTML = icon ? ico(icon) : text;
      b.title = title;
      return b;
    };
    const prev = btn('prev', '前のスライド');
    const play = btn('pause', '再生/一時停止');
    const next = btn('next', '次のスライド');
    const spd = btn('', '再生速度', `${narSpeed()}x`);
    const exit = btn('x', '終了');
    const paintPlay = (playing) => { play.innerHTML = ico(playing ? 'pause' : 'play'); };
    prev.onclick = () => { go(-1); };
    next.onclick = () => { go(1); };
    play.onclick = () => {
      const na = document.getElementById('narrator');
      if (!na) return;
      if (state.narrate && !na.paused) {
        // 一時停止=自動再生そのものを止める(ページ送りで勝手に鳴らさない)
        state.narrate = false;
        na.dataset.pausedPos = String(state.pos);
        na.pause();
        paintPlay(false);
      } else if (na.paused && na.src && na.dataset.pausedPos === String(state.pos)) {
        // 同じスライドなら止めた位置から再開
        state.narrate = true;
        na.play().catch(() => {});
        paintPlay(true);
      } else {
        state.narrate = true;
        playNarration();
        paintPlay(true);
      }
    };
    spd.onclick = () => { cycleNarSpeed(); spd.textContent = `${narSpeed()}x`; };
    exit.onclick = () => { location.href = './'; };
    bar.append(prev, play, next, spd, exit);
    document.body.appendChild(bar);
    ['mousemove', 'pointerdown', 'touchstart', 'keydown'].forEach((ev) => {
      addEventListener(ev, revealWatchControls, { passive: true });
    });
    bar.addEventListener('focusin', revealWatchControls);
    bar.addEventListener('pointerenter', revealWatchControls);
    revealWatchControls();
    // 自動でナレーション開始(音声はユーザー操作後でないと再生できないブラウザがあるため、失敗時は▶表示)
    state.narrate = true;
    const na = document.getElementById('narrator');
    playNarration();
    if (na) na.addEventListener('play', () => { paintPlay(true); }, { once: false });
    if (na) na.addEventListener('pause', () => { paintPlay(false); });
  }

  let toastT = null;
  function toast(msg) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.style.cssText = 'position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:60;background:rgba(23,23,28,.92);color:#eee;font-size:13px;padding:8px 16px;border-radius:10px;transition:opacity .3s;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(toastT);
    toastT = setTimeout(() => { el.style.opacity = '0'; }, 1800);
  }
  function fit() {
    // スライドは常に正立で幅高さにフィットさせる(縦持ちでの90度回転は
    // 「画面は縦なのに中身が横向き」になり不評だったため廃止)
    const deck = document.getElementById('deck');
    if (!deck) return;
    const stage = document.getElementById('stage');
    const watchOnly = document.body.classList.contains('watch-only');
    const rect = stage && watchOnly ? stage.getBoundingClientRect() : null;
    const vv = window.visualViewport;
    const w = Math.max(1, watchOnly ? (rect && rect.width || vv && vv.width || innerWidth) : innerWidth);
    const h = Math.max(1, watchOnly ? (rect && rect.height || vv && vv.height || innerHeight) : innerHeight);
    const s = Math.min(w / 1280, h / 720) * 0.985;
    deck.style.transformOrigin = 'center center';
    deck.style.transform = 'scale(' + s + ')';
  }
  function refit() {
    fit();
    setTimeout(fit, 80);
    setTimeout(fit, 260);
  }
  addEventListener('resize', refit);
  addEventListener('orientationchange', refit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);

  function current() {
    const e = state.playlist[state.pos];
    if (!e) return null;
    if (e.demo != null) {
      const d = state.config.demos[e.demo] || {};
      if (d.ti) return { lect: d.l || '', lectSub: d.t || '' };
      if (d.ag) return { agenda: d.l || 'アジェンダ' };
      if (d.s) return { section: d.l || '', lead: d.t || '' };
      return { demo: d.t || '', demoLabel: d.l || 'デモ' };
    }
    const m = modById[e.mid];
    return { m, slide: e.sid === '__cover' ? null : m.slides.find(s => s.id === e.sid) };
  }

  function renderSlide() {
    const deck = document.getElementById('deck');
    const cur = current();
    if (!deck || !cur) { exitShow(); return; }
    if (cur.demo !== undefined || cur.section !== undefined || cur.lect !== undefined || cur.agenda !== undefined) {
      // 差し込みスライド(区切り・扉・タイトル・アジェンダ): 音声は無し。自動ナレーション状態は保ったまま一時停止する
      deck.innerHTML = cur.lect !== undefined
        ? lectHTML(cur.lect, cur.lectSub)
        : cur.agenda !== undefined
          ? agendaHTML(cur.agenda)
          : cur.section !== undefined
            ? sectionHTML(cur.section, cur.lead)
            : demoHTML(cur.demoLabel, cur.demo);
      renderHUD();
      const prog = document.getElementById('progress');
      if (prog) prog.style.width = ((state.pos + 1) / state.playlist.length * 100) + '%';
      const nb = document.getElementById('notebar');
      if (nb) { nb.innerHTML = ''; nb.className = ''; }
      const na = document.getElementById('narrator');
      if (na) na.pause();
      return;
    }
    const { m, slide } = cur;
    const lvl = state.config.modules[m.id].level;
    deck.innerHTML = slide ? slideHTML(m, slide, lvl) : coverHTML(m);
    // 「同じ図が育つ」: data-minlv / data-maxlv の付いた要素をレベルで出し分け
    deck.querySelectorAll('[data-minlv], [data-maxlv]').forEach(el => {
      const lo = +(el.dataset.minlv || 1), hi = +(el.dataset.maxlv || 3);
      if (lvl < lo || lvl > hi) el.style.display = 'none';
    });
    initTimers(deck);
    adjustFooter(deck.querySelector('.slide'));
    renderHUD();
    const prog = document.getElementById('progress');
    if (prog) prog.style.width = ((state.pos + 1) / state.playlist.length * 100) + '%';
    const nb = document.getElementById('notebar');
    if (nb) {
      const note = slide && slide.note ? pick(slide.note, lvl) : (slide ? '' : m.note || '');
      const scr = (D.scripts[m.id] || {})[slide ? slide.id : 'cover'] || '';
      const parts = [];
      if (note) parts.push(`<div class="nb-note"><b>メモ</b> ${esc(note)}</div>`);
      if (scr) parts.push(`<div class="nb-scr"><b>音声</b> ${esc(scr)}</div>`);
      nb.innerHTML = parts.join('');
      nb.className = state.noteOn && parts.length ? 'on' : '';
      const wc = document.getElementById('watchcaption');
      if (wc) {
        const title = slide ? (pick(slide.title, lvl) || m.name) : m.name;
        const body = scr || note || (slide ? (pick(slide.msg, lvl) || '') : (m.lead || ''));
        wc.innerHTML = '<b>' + esc(title) + '</b>' + (body ? '<p>' + esc(body) + '</p>' : '');
      }
    }
    // 視聴モード: 最終スライドまで到達したら「授業」を修了記録(進捗ストアは学習面の共有ロジック)
    if (window.WATCH_ONLY && state.solo && window.LEARN && state.pos === state.playlist.length - 1) {
      window.LEARN.progress.mark(state.solo, 'lesson');
      window.LEARN.progress.setDone(state.solo);
    }
    if (state.narrate) playNarration();
  }

  /* ---- 差し込みスライド(デモ・休憩など。研修セット作成で任意の位置に挟める) ---- */
  function demoHTML(label, text) {
    const word = label || 'デモ';
    const long = String(word).length > 6; // 長い文言は少し小さく
    return `<section class="slide demo">
      <h2 class="d-word"${long ? ' style="font-size:64px;letter-spacing:.1em;text-indent:.1em"' : ''}>${esc(word)}</h2>
      <div class="s-bar"></div>
      ${text ? `<p class="d-cap">${esc(text)}</p>` : ''}
    </section>`;
  }

  /* ---- レクチャー全体のタイトルページ(センター寄せ・ヘアライン枠) ---- */
  function lectHTML(title, sub) {
    return `<section class="slide lect">
      <div class="lect-frame"></div>
      <h2 class="s-title">${esc(title || '')}</h2>
      <div class="s-bar"></div>
      ${sub ? `<p class="s-lead">${esc(sub)}</p>` : ''}
    </section>`;
  }

  /* ---- アジェンダページ(内容は流れの扉タイトルから自動生成。扉が無ければユニット名) ---- */
  function agendaItems() {
    const c = state.config;
    const gates = [], units = [];
    flowIds().forEach(id => {
      if (id.charAt(0) === '~') {
        const d = c.demos[id.slice(1)] || {};
        if (d.s && String(d.l || '').trim()) gates.push(String(d.l).trim());
        return;
      }
      const m = modById[id];
      if (m) units.push(m.name);
    });
    return gates.length ? gates : units;
  }
  function agendaHTML(title) {
    const all = agendaItems();
    const items = all.slice(0, 14);
    const more = all.length - items.length;
    return `<section class="slide agenda">
      <h2 class="s-title">${esc(title || 'アジェンダ')}</h2>
      <div class="s-bar"></div>
      <div class="ag-list${items.length > 7 ? ' two' : ''}">
        ${items.map((t, i) => `<div class="ag-item"><span class="ag-n">${String(i + 1).padStart(2, '0')}</span><span class="ag-t">${esc(t)}</span></div>`).join('')}
        ${more > 0 ? `<div class="ag-item ag-more">ほか${more}件</div>` : ''}
      </div>
    </section>`;
  }

  /* ---- 扉スライド(セクション表紙。ユニット表紙と同じ組版) ---- */
  function sectionHTML(title, lead) {
    return `<section class="slide cover gate">
      <h2 class="s-title">${esc(title || '')}</h2>
      <div class="s-bar"></div>
      ${lead ? `<p class="s-lead">${esc(lead)}</p>` : ''}
    </section>`;
  }

  /* ---- 表紙(自動生成) ---- */
  function coverHTML(m) {
    return `<section class="slide cover">
      <p class="s-kicker">${esc(m.genre)}</p>
      <h2 class="s-title">${esc(m.name)}</h2>
      <div class="s-bar"></div>
      <p class="s-lead">${esc(m.lead)}</p>
      ${constellation(m.id)}
    </section>`;
  }
  // モジュールIDから決定論的に生成するスキルツリーモチーフ
  function constellation(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
    const n = 8 + Math.floor(rnd() * 3);
    const pts = [];
    for (let i = 0; i < n; i++) pts.push({ x: 30 + rnd() * 290, y: 30 + rnd() * 300 });
    const cx = pts.reduce((a, p) => a + p.x, 0) / n, cy = pts.reduce((a, p) => a + p.y, 0) / n;
    const ord = pts.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    let path = '';
    ord.forEach((p, i) => { path += (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ' '; });
    path += 'Z';
    let chords = '';
    for (let i = 0; i < 2; i++) {
      const a = ord[Math.floor(rnd() * n)], b = ord[Math.floor(rnd() * n)];
      chords += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#E4E4E8" stroke-width="1.5"/>`;
    }
    const acc = ord[Math.floor(rnd() * n)];
    const dots = ord.map(p => p === acc
      ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="16" fill="none" stroke="var(--accent)" stroke-width="2" opacity=".4"/>
         <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="var(--accent)"/>`
      : `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6" fill="#fff" stroke="#D8DAE0" stroke-width="2"/>`).join('');
    return `<svg class="c-net" width="360" height="380" viewBox="0 0 350 360" xmlns="http://www.w3.org/2000/svg">
      <path d="${path}" fill="none" stroke="#E4E4E8" stroke-width="1.5"/>${chords}${dots}</svg>`;
  }

  /* ---- 本文スライド(固定骨格) ---- */
  function slideHTML(m, sl, lvl) {
    const title = pick(sl.title, lvl) || '';
    const msg = pick(sl.msg, lvl) || '';
    const point = pick(sl.point, lvl);
    const body = pick(sl.body, lvl) || {};
    const srcs = (sl.sources && sl.sources.length)
      ? `<div class="s-src">出典 ${sl.sources.map(s2 =>
          `<a href="${esc(s2.url)}" target="_blank" rel="noopener">${esc(s2.label)}&nbsp;↗</a>`).join('')}</div>`
      : '';
    // 時事パートには時点を明示する(asOf: 'YYYY-MM')
    const asof = sl.asOf
      ? `<div class="s-asof">${esc(String(sl.asOf).replace(/^(\d{4})-0?(\d+)$/, '$1年$2月'))}時点</div>` : '';
    return `<section class="slide">
      <h2 class="s-title">${esc(title)}</h2>
      <div class="s-bar"></div>
      <p class="s-msg">${esc(msg)}</p>
      <div class="s-body">${bodyHTML(body)}</div>
      ${point ? `<div class="s-point"><p>${esc(point)}</p></div>` : ''}
      ${srcs}${asof}
    </section>`;
  }

  function bodyHTML(b) {
    if (b.cards) {
      return '<div class="cards">' + b.cards.map(cd =>
        `<div class="card"${cd.minlv ? ` data-minlv="${cd.minlv}"` : ''}>${cd.label ? `<div class="cl">${esc(cd.label)}</div>` : ''}<div class="ch">${mathify(esc(cd.head))}</div><div class="ct">${mathify(md(cd.text))}</div></div>`).join('') + '</div>';
    }
    if (b.table) {
      const w = b.table.widths || [];
      const th = b.table.header.map((hh, i) => `<th${w[i] ? ` style="width:${w[i]}%"` : ''}>${esc(hh)}</th>`).join('');
      const trs = b.table.rows.map(r => '<tr>' + r.map(cell => `<td>${md(cell)}</td>`).join('') + '</tr>').join('');
      return `<div style="display:flex;align-items:center"><table class="tbl"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table></div>`;
    }
    if (b.steps) {
      // 番号はCSSカウンタ(minlvで隠れた手順を飛ばして採番するため)
      const steps = '<div class="steps">' + b.steps.map(s =>
        `<div class="step"${s.minlv ? ` data-minlv="${s.minlv}"` : ''}><div class="sn"></div><div class="st"><b>${esc(s.head)}</b>${md(s.text)}</div></div>`).join('') + '</div>';
      if (b.timer) {
        return `<div class="hands">${steps}
          <div class="timer"><div class="tl">演習タイマー</div>
          <div class="td" data-minutes="${b.timer}">${String(b.timer).padStart(2, '0')}:00</div>
          <div class="tb"><button class="tstart">スタート</button><button class="treset">リセット</button></div></div></div>`;
      }
      return steps;
    }
    if (b.plist) {
      return '<div class="plist"><ul>' + b.plist.map(it => {
        const o = typeof it === 'string' ? { text: it } : it;
        return `<li${o.minlv ? ` data-minlv="${o.minlv}"` : ''}>${mathify(md(o.text))}</li>`;
      }).join('') + '</ul></div>';
    }
    if (b.panel) {
      const p = b.panel;
      let inner = '';
      if (p.formula || p.tex) inner += `<div><div class="formula">${p.tex ? texToHtml(p.tex, true) : esc(p.formula)}</div>${p.note ? `<div class="formula-note">${mathify(esc(p.note))}</div>` : ''}</div>`;
      if (p.split) inner += ((p.formula || p.tex) ? '<div class="hr"></div>' : '') +
        '<div class="split">' + p.split.map(s => `<div><div class="sh">${mathify(esc(s.head))}</div><div class="st">${mathify(md(s.text))}</div></div>`).join('') + '</div>';
      return `<div class="panel">${inner}</div>`;
    }
    if (b.figure) {
      return `<div class="figwrap">${window.FIG ? window.FIG.render(b.figure) : (b.figure.svg || '')}</div>`;
    }
    if (b.html) {
      const m = String(b.html).match(/^@shared:([\w-]+)$/);
      return m ? ((D.shared && D.shared[m[1]]) || '') : b.html;
    }
    return '';
  }

  /* ---- 演習タイマー ---- */
  function initTimers(root) {
    root.querySelectorAll('.timer').forEach(box => {
      const disp = box.querySelector('.td');
      const start = box.querySelector('.tstart'), reset = box.querySelector('.treset');
      if (!disp || !start || !reset) return;
      const DUR = parseInt(disp.dataset.minutes || '10', 10) * 60;
      let remain = DUR, tick = null;
      const render = () => {
        disp.textContent = String(Math.floor(remain / 60)).padStart(2, '0') + ':' + String(remain % 60).padStart(2, '0');
        disp.classList.toggle('done', remain === 0);
      };
      render();
      start.onclick = () => {
        if (tick) { clearInterval(tick); tick = null; return; }
        if (remain === 0) remain = DUR;
        tick = setInterval(() => { remain = Math.max(0, remain - 1); render(); if (!remain) { clearInterval(tick); tick = null; } }, 1000);
      };
      reset.onclick = () => { if (tick) { clearInterval(tick); tick = null; } remain = DUR; render(); };
    });
  }

  /* ---- HUD ---- */
  function renderHUD() {
    const hud = document.getElementById('hud');
    const cur = current();
    if (!hud || !cur) return;
    const isFiller = cur.demo !== undefined || cur.section !== undefined || cur.lect !== undefined || cur.agenda !== undefined;
    const m = cur.m;
    const cm = isFiller ? null : state.config.modules[m.id];
    const multi = !isFiller && (m.levels || [1]).length > 1;
    const lvBtns = multi ? [1, 2, 3].map(l =>
      `<button class="lv ${cm.level === l ? 'active' : ''}" data-hlv="${l}" ${(m.levels || []).includes(l) ? '' : 'disabled'}>L${l}</button>`).join('') : '';
    hud.innerHTML = `
      <button data-h="prevu" title="前のユニットへ (↑)">«</button>
      <button data-h="prev" title="前へ (←)">‹</button>
      <button data-h="next" title="次へ (→)">›</button>
      <button data-h="nextu" title="次のユニットへ (↓)">»</button>
      <span class="hud-info">${state.pos + 1} / ${state.playlist.length}</span>
      <span class="hud-info">${isFiller ? esc(cur.lect !== undefined ? 'タイトル' : cur.agenda !== undefined ? 'アジェンダ' : cur.section !== undefined ? '扉' : (cur.demoLabel || 'デモ')) : `${esc(m.id)} ${esc(m.name)}`}</span>
      ${lvBtns}
      <button data-h="note" title="メモ (N)">メモ</button>
      <button data-h="narr" title="自動ナレーション (P)" class="${state.narrate ? 'lv active' : ''}">音声</button>
      <button data-h="exit" title="終了 (Esc)">終了</button>`;
    hud.querySelector('[data-h="prev"]').onclick = () => go(-1);
    hud.querySelector('[data-h="next"]').onclick = () => go(1);
    hud.querySelector('[data-h="prevu"]').onclick = () => jumpUnit(-1);
    hud.querySelector('[data-h="nextu"]').onclick = () => jumpUnit(1);
    hud.querySelector('[data-h="note"]').onclick = toggleNote;
    hud.querySelector('[data-h="narr"]').onclick = () => { toggleNarrate(); renderHUD(); };
    hud.querySelector('[data-h="exit"]').onclick = exitShow;
    hud.querySelectorAll('[data-hlv]').forEach(b => b.onclick = () => setLevel(+b.dataset.hlv));
  }

  function go(d) {
    const np = state.pos + d;
    if (np < 0 || np >= state.playlist.length) return;
    state.pos = np;
    renderSlide();
  }
  // ユニット単位のジャンプ(↑↓キー): 飛ばしながら進行する授業運用のため、
  // 次のユニット/区切りの頭へ一発で移動する。↑は「まず今のユニットの頭へ、既に頭なら前のユニットの頭へ」
  function blockKeyAt(i) {
    const e = state.playlist[i];
    return e.demo != null ? '~' + e.demo : e.mid;
  }
  function blockStart(i) {
    let s = i;
    while (s > 0 && blockKeyAt(s - 1) === blockKeyAt(i)) s--;
    return s;
  }
  function jumpUnit(dir) {
    const cur = blockKeyAt(state.pos);
    if (dir > 0) {
      for (let i = state.pos + 1; i < state.playlist.length; i++) {
        if (blockKeyAt(i) !== cur) { state.pos = i; renderSlide(); return; }
      }
      return; // 最後のユニット内なら何もしない
    }
    const head = blockStart(state.pos);
    state.pos = state.pos > head ? head : blockStart(Math.max(0, head - 1));
    renderSlide();
  }
  function toggleNote() { state.noteOn = !state.noteOn; renderSlide(); }

  function setLevel(l) {
    const cur = current();
    if (!cur || !cur.m) return;
    const m = cur.m;
    if (!(m.levels || [1]).includes(l)) return;
    const curSid = state.playlist[state.pos].sid;
    state.config.modules[m.id].level = l;
    saveConfig();
    buildPlaylist();
    let i = state.playlist.findIndex(e => e.mid === m.id && e.sid === curSid);
    if (i < 0 && curSid !== '__cover') {
      // 現スライドがこのレベルに無い → 同モジュール内で直前の見えるスライドへ
      const idx = m.slides.findIndex(s => s.id === curSid);
      for (let k = idx - 1; k >= 0 && i < 0; k--) i = state.playlist.findIndex(e => e.mid === m.id && e.sid === m.slides[k].id);
      if (i < 0) i = state.playlist.findIndex(e => e.mid === m.id);
    }
    state.pos = Math.max(0, i);
    renderSlide();
  }

  /* ---- 入力 ---- */
  addEventListener('keydown', ev => {
    if (state.screen !== 'show') return;
    if (ev.target.matches('input, textarea')) return;
    switch (ev.key) {
      case 'ArrowRight': case ' ': case 'PageDown': ev.preventDefault(); go(1); break;
      case 'ArrowLeft': case 'PageUp': ev.preventDefault(); go(-1); break;
      case 'ArrowDown': ev.preventDefault(); jumpUnit(1); break;
      case 'ArrowUp': ev.preventDefault(); jumpUnit(-1); break;
      case 'Home': state.pos = 0; renderSlide(); break;
      case 'End': state.pos = state.playlist.length - 1; renderSlide(); break;
      case '1': case '2': case '3': setLevel(+ev.key); break;
      case 'n': case 'N': toggleNote(); break;
      case 'm': case 'M': document.body.classList.toggle('navvis'); break;
      case 'p': case 'P': toggleNarrate(); break;
      case 's': case 'S': cycleNarSpeed(); break;
      case 'b': case 'B': { const bo = document.getElementById('blackout'); if (bo) bo.classList.toggle('on'); break; }
      case 'f': case 'F': document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); break;
      case 'Escape': if (window.WATCH_ONLY) { location.href = './'; } else exitShow(); break;
    }
  });
  addEventListener('click', ev => {
    if (state.screen !== 'show') return;
    if (ev.target.closest('#hud, .timer, button, a, #notebar')) return;
    const deck = document.getElementById('deck');
    if (!deck || !deck.contains(ev.target)) return;
    const r = deck.getBoundingClientRect();
    go((ev.clientX - r.left) / r.width > 0.35 ? 1 : -1);
  });
  // メニュー(HUD)は基本非表示。Mキーでトグル(exitShow時に解除)

  /* ---------- 図解テンプレの見本ページ(#figtest) ---------- */
  function renderFigTest() {
    document.body.className = 'admin';
    const samples = [
      ['compare', { kind: 'compare', left: { head: '比較A(従来・サブ色)', sub: ['説明1行目', '説明2行目'], foot: '結果の一言' }, right: { head: '比較B(主役・メイン色)', sub: '説明1行', foot: '結果の一言' } }],
      ['flow', { kind: 'flow', items: [{ head: '入力', sub: '説明' }, { head: '処理', sub: '説明' }, { head: '出力', sub: '説明つき' }] }],
      ['bars', { kind: 'bars', suffix: '%', items: [{ label: '項目A', value: 72 }, { label: '項目B', value: 45, note: '補足メモ' }, { label: '項目C', value: 18 }] }],
      ['matrix', { kind: 'matrix', x: ['手作業', '自動'], y: ['低頻度', '高頻度'], accent: 1, quads: [{ head: '現状維持' }, { head: 'AIに任せる', sub: 'ここが狙い目' }, { head: 'ときどき手で' }, { head: '仕組み化' }] }],
      ['layers', { kind: 'layers', accent: 2, items: [{ head: 'アプリ層', sub: '説明' }, { head: 'モデル層' }, { head: 'インフラ層', sub: '説明' }] }],
      ['layers(pyramid)', { kind: 'layers', shape: 'pyramid', accent: 0, items: [{ head: '頂点' }, { head: '中間' }, { head: '土台', sub: '説明' }] }],
      ['timeline', { kind: 'timeline', items: [{ date: '2017', label: '出来事A' }, { date: '2020', label: '出来事B' }, { date: '2022', label: ['出来事C', '2行目'] }, { date: '2026', label: 'いま' }] }],
      ['cycle', { kind: 'cycle', center: 'ループ', items: [{ head: '計画' }, { head: '実行' }, { head: '確認' }, { head: '修正' }] }],
      ['axis', { kind: 'axis', left: 'ルール固定', right: '自律判断', items: [{ label: '電卓', pos: 4 }, { label: 'Excel', pos: 22 }, { label: 'チャットAI', pos: 62 }, { label: 'エージェント', pos: 93, accent: true }] }],
      ['venn', { kind: 'venn', a: '人の強み', b: 'AIの強み', overlap: ['協働の領域', '(ここを設計する)'] }],
      ['funnel', { kind: 'funnel', items: [{ head: '全業務', sub: '説明' }, { head: '言語化できる業務' }, { head: 'AIに任せる業務' }] }],
      ['curve', { kind: 'curve', x: '学習の回数', y: '損失', series: [
        { points: [[0, 90], [15, 55], [35, 30], [60, 18], [100, 12]], label: '訓練誤差', accent: true },
        { points: [[0, 92], [20, 55], [45, 38], [70, 40], [100, 52]], label: '検証誤差', dash: true },
      ], marks: [{ x: 45, y: 38, label: 'ここで止める', drop: true }] }],
      ['graph', { kind: 'graph', nodes: [
        { id: 'x', label: '入力', x: 8, y: 50, dot: true },
        { id: 'h1', label: '判断が要る?', x: 35, y: 50 },
        { id: 'a', label: '人がやる', x: 68, y: 20 },
        { id: 'b', label: 'AIに任せる', x: 68, y: 78, accent: true },
        { id: 'c', label: '結果を確認', x: 92, y: 50, dot: true },
      ], edges: [
        { from: 'x', to: 'h1' },
        { from: 'h1', to: 'a', label: 'はい' },
        { from: 'h1', to: 'b', label: 'いいえ', accent: true },
        { from: 'b', to: 'c' }, { from: 'a', to: 'c', dash: true },
      ] }],
      ['custom(職人待ち仮置き)', { kind: 'custom', brief: '新入社員の会社見取り図(オフィス俯瞰)' }],
    ];
    app.innerHTML = '<div class="figtest" style="max-width:1180px;margin:0 auto;padding:30px 20px">' +
      samples.map(([name, f]) =>
        `<div style="background:#fff;border-radius:12px;padding:18px 22px;margin-bottom:18px;box-shadow:0 1px 3px rgba(0,0,0,.1)">
          <div style="font-weight:700;margin-bottom:10px;font-family:monospace;color:#5F6368">${esc(name)}</div>${window.FIG.render(f)}</div>`).join('') + '</div>';
  }

  /* ---------- 自作図(raw SVG)の一覧ページ(#customs) — 職人図の全数チェック用 ---------- */
  function renderCustomGallery() {
    document.body.className = 'admin';
    const items = [];
    modules.forEach(m => (m.slides || []).forEach(sl => {
      const f = sl.body && sl.body.figure;
      if (f && f.svg) items.push({ mid: m.id, sl });
    }));
    app.innerHTML = '<div class="figtest" style="max-width:1180px;margin:0 auto;padding:30px 20px">' +
      `<h1 style="font-size:22px;margin-bottom:6px">自作図(raw SVG)一覧 — ${items.length}枚</h1>
       <p style="color:#5F6368;font-size:14px;margin-bottom:22px">クリックでそのスライドの単独表示(#present)へ。テンプレ図の見本は <a href="#figtest" onclick="location.reload()">#figtest</a></p>` +
      items.map(({ mid, sl }) =>
        `<div style="background:#fff;border-radius:12px;padding:18px 22px;margin-bottom:18px;box-shadow:0 1px 3px rgba(0,0,0,.1)">
          <div style="font-weight:700;margin-bottom:10px;color:#202124">
            <a href="#present=${esc(sl.id)}" onclick="location.reload()" style="font-family:monospace;color:var(--accent);text-decoration:none">${esc(sl.id)}</a>
            <span style="margin-left:10px">${esc(pick(sl.title, 1) || '')}</span>
            <span style="margin-left:10px;color:#9AA0A6;font-weight:400;font-size:13px">${esc(mid)}章</span>
          </div>${sl.body.figure.svg}</div>`).join('') + '</div>';
  }

  /* ---------- 起動 ---------- */
  state.config = loadConfig() || defaultConfig();
  if (window.WATCH_ONLY) {
    state.config.accent = '#047857';
    state.config.accent2 = '#B45309';
    state.config.covers = true;
    state.config.sums = true;
  }
  applyColors();
  if (location.hash === '#figtest') { renderFigTest(); return; }
  if (location.hash === '#customs') { renderCustomGallery(); return; }
  // #deck=<プリセットID> または #deck=A:1,~<デモ文言encodeURIComponent>,B:2,…&ac=7724EB&ac2=0F766E
  // ID形式(コロン・~無し)はローカル保存のプリセットを引き当てる。長い形式は共有用に後方互換で残す
  const dk = location.hash.match(/^#deck=([A-Za-z0-9:,%!'()*._~^\-]+)(?:&ac=([0-9A-Fa-f]{6}))?(?:&ac2=([0-9A-Fa-f]{6}))?$/);
  if (dk) {
    if (dk[1].includes(':') || dk[1].includes('~')) {
      applyDeck(dk[1], dk[2], dk[3]);
    } else {
      const p = loadPresets().find(x => x.id === dk[1]);
      if (p) { applyDeck(p.spec, p.ac, p.ac2); state.config.activePreset = dk[1]; }
      else if (window.DECKSTORE) {
        // このブラウザに無いGUIDはFirestoreから解決し、ローカル一覧にも取り込む(以後は即時)
        window.DECKSTORE.fetchDeck(dk[1]).then(rp => {
          if (!rp || !rp.spec) return;
          applyDeck(rp.spec, rp.ac, rp.ac2);
          const ps = loadPresets();
          if (!ps.some(x => x.id === dk[1])) {
            ps.unshift({ id: dk[1], name: rp.name || '共有セット', spec: rp.spec, ac: rp.ac, ac2: rp.ac2, at: new Date().toISOString() });
            savePresets(ps);
          }
          state.config.activePreset = dk[1];
          saveConfig();
          if (state.screen === 'admin') renderAdmin();
        });
      }
    }
  }
  // #present / #present=F / #present=F-3 / #present=F-1&lv=2(検証・ブックマーク用)
  // 学習者の視聴モード(#watch=UNIT) — ソロ再生+自動ナレーション+タッチUI。管理UIには入れない
  if (window.WATCH_ONLY) {
    const wm = location.hash.match(/^#watch=([A-Za-z0-9-]+)$/);
    const wid = wm && modById[wm[1]] ? wm[1] : null;
    if (!wid || !(modById[wid].slides || []).length) { location.href = './'; return; }
    state.config.modules[wid].on = true;
    startShow(wid, true);
    buildWatchUI(wid);
    return;
  }
  // #print / #print=<スペック or プリセットID>: 配布資料の印刷ビューを直接開く(検証・ブックマーク用)
  const pr = location.hash.match(/^#print(?:=([A-Za-z0-9:,%!'()*._~^\-]+))?$/);
  if (pr) {
    if (pr[1]) {
      if (/[:~^!]/.test(pr[1])) applyDeck(pr[1]);
      else {
        const p = loadPresets().find(x => x.id === pr[1]);
        if (p) { applyDeck(p.spec, p.ac, p.ac2); state.config.activePreset = pr[1]; }
      }
    }
    if (renderPrint()) return;
  }
  const h = location.hash.match(/^#present(?:=([A-Za-z0-9-]+))?(?:&lv=([123]))?$/);
  if (h) {
    const target = h[1];
    let mid = null, sid = null;
    if (target) {
      if (modById[target]) { mid = target; sid = '__cover'; }
      else {
        const mm = modules.find(m => (m.slides || []).some(s => s.id === target));
        if (mm) { mid = mm.id; sid = target; }
      }
    }
    if (h[2] && mid && (modById[mid].levels || [1]).includes(+h[2])) state.config.modules[mid].level = +h[2];
    startShow();
    if (mid) {
      const i = state.playlist.findIndex(e => e.mid === mid && e.sid === sid);
      if (i >= 0) { state.pos = i; renderSlide(); }
    }
  } else {
    renderAdmin();
  }

  // プリセット一覧の自己修復: ローカル(このブラウザ)とFirestoreの写しを突き合わせる。
  // ローカルに無い共有プリセットは取り込み、Firestoreに無いローカル分は写しを作る
  // (ブラウザのサイトデータ削除・別端末・PWAとブラウザの保存領域分離で「消えた」を防ぐ)
  if (!window.WATCH_ONLY && window.DECKSTORE && window.DECKSTORE.listRemote) {
    window.DECKSTORE.listRemote().then(remote => {
      if (!remote) return;
      const ps = loadPresets();
      let added = 0;
      remote.forEach(r => {
        if (!r.spec) return;
        if (!ps.some(p => p.id === r.id)) {
          ps.push({ id: r.id, name: r.name || '共有セット', spec: r.spec, ac: r.ac, ac2: r.ac2, at: new Date().toISOString() });
          added++;
        }
      });
      ps.forEach(p => { if (!remote.some(r => r.id === p.id)) window.DECKSTORE.save(p); });
      if (added) {
        savePresets(ps);
        if (state.screen === 'admin') renderAdmin();
      }
    });
  }
};
