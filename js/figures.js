/* ============================================================
   図解テンプレライブラリ
   figure: {kind: '...', ...} のデータから規約準拠のSVGを生成する。
   執筆側(Sonnet)はデータを書くだけ。型で表現できない図は
   {kind:'custom', brief:'...'} で仮置きし、職人(Fable)が
   figure: {svg:'...'} の raw SVG に差し替える。
   API は docs/slide-spec.md の「図解テンプレ」を参照。
   ------------------------------------------------------------
   共通スタイル: パネル#F6F6F8 / 枠#D8DAE0 / 主文字#1A1A1A /
   副#666 / 淡#999 / 主役=var(--accent) / 対比=var(--accent2)
   フォントは19px以上。viewBox幅は1140固定
   ============================================================ */
(function () {
  'use strict';
  const INK = '#1A1A1A', SUB = '#666666', FAINT = '#999999';
  const PANEL = '#F6F6F8', BORDER = '#D8DAE0', WHITE = '#FFFFFF';
  const AC = 'var(--accent)', AC2 = 'var(--accent2)';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = v => v == null ? [] : (Array.isArray(v) ? v : [v]);
  const wrap = (h, inner) => `<svg viewBox="0 0 1140 ${h}" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">${inner}</svg>`;
  const txt = (x, y, s, size, fill, opts) => {
    const o = opts || {};
    // 白フチ(halo)で、罫線・矢印の上でも文字が読めるようにする
    return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" font-size="${size}" fill="${fill}"${o.bold ? ' font-weight="bold"' : ''} stroke="#FFFFFF" stroke-width="${Math.max(4, Math.round(size * 0.26))}" paint-order="stroke" stroke-linejoin="round">${esc(s)}</text>`;
  };
  // 長い文字列を最大幅(文字数)で自動折り返し。
  // 文節の切れ目(かな→漢字/カタカナの境目、句読点の直後)を優先して折る — 「〜の近さ|で探す」のような不自然な改行を避ける
  const isHira = c => c >= 'ぁ' && c <= 'ゟ';
  const isKataKan = c => (c >= '゠' && c <= 'ヿ') || (c >= '一' && c <= '鿿');
  const AFTER_OK = new Set([...'、。・!?…)」』】']);
  const breakAt = (s, maxChars) => {
    const lo = Math.max(2, Math.floor(maxChars * 0.5));
    let weak = 0;
    for (let i = Math.min(maxChars, s.length - 1); i >= lo; i--) {
      if (AFTER_OK.has(s[i - 1]) || s[i - 1] === ' ') return i; // 句読点・閉じ括弧の直後 = 最強
      if (isHira(s[i - 1]) && isKataKan(s[i])) {
        if (isHira(s[i - 2])) return i;                         // かな2連続→漢字 = 接続語の切れ目(強)
        if (!weak) weak = i;                                    // 「〜の|近さ」のような弱い切れ目は保留
      }
    }
    let cut = weak || maxChars; // 弱い切れ目 > 幅での機械折り
    while (cut < s.length && AFTER_OK.has(s[cut])) cut++; // 行頭禁則(、。」等が次の行頭に来ないよう送り込む)
    return cut;
  };
  const wrapLines = (v, maxChars, maxLines) => {
    const out = [];
    for (const ln of lines(v)) {
      let s = [...String(ln)];
      if (!s.length) continue;
      while (s.length > maxChars && out.length < maxLines - 1) {
        const cut = breakAt(s, maxChars);
        out.push(s.slice(0, cut).join(''));
        s = s.slice(cut);
      }
      out.push(s.join(''));
      if (out.length >= maxLines) break;
    }
    return out.slice(0, maxLines);
  };
  const arrow = (x1, y, x2) =>
    `<line x1="${x1}" y1="${y}" x2="${x2 - 16}" y2="${y}" stroke="${FAINT}" stroke-width="3"/>` +
    `<polygon points="${x2 - 16},${y - 9} ${x2},${y} ${x2 - 16},${y + 9}" fill="${FAINT}"/>`;
  const box = (x, y, w, h, accent) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${accent ? WHITE : PANEL}" stroke="${accent ? AC : BORDER}"${accent ? ' stroke-width="2.5"' : ''}/>`;

  const KINDS = {};

  /* ---- compare: 左右対比。左=サブ色見出し、右=主役(アクセント枠) ---- */
  KINDS.compare = function (f) {
    const H = 280;
    const side = (o, x, accent) => {
      const cx = x + 270;
      let s = box(x, 20, 540, 230, accent);
      s += txt(cx, 64, o.head, 22, accent ? AC : AC2, { bold: true });
      wrapLines(o.sub, 23, 2).forEach((ln, i) => { s += txt(cx, 112 + i * 32, ln, 21, INK); });
      if (o.foot) {
        s += `<rect x="${x + 40}" y="172" width="460" height="52" rx="8" fill="${accent ? PANEL : WHITE}" stroke="${BORDER}"/>`;
        s += txt(cx, 205, o.foot, 20, accent ? AC : SUB, { bold: !!accent });
      }
      return s;
    };
    return wrap(H, side(f.left, 10, false) + side(f.right, 590, true));
  };

  /* ---- flow / arrowsteps: 箱と矢印の段階遷移(2〜5個)。長文は自動折り返し ---- */
  KINDS.flow = function (f) {
    const items = f.items.slice(0, 5);
    const n = items.length;
    const gap = 56;
    const w = Math.floor((1120 - gap * (n - 1)) / n);
    const headMax = Math.max(4, Math.floor((w - 20) / 21));
    const subMax = Math.max(4, Math.floor((w - 22) / 19));
    const heads = items.map(it => wrapLines(it.head, headMax, 2));
    const subs = items.map(it => wrapLines(it.sub, subMax, 3));
    const maxHead = Math.max(...heads.map(a => a.length));
    const maxSub = Math.max(...subs.map(a => a.length), 0);
    const hasSub = maxSub > 0;
    const bh = hasSub ? 60 + maxHead * 30 + maxSub * 27 + 14 : 40 + maxHead * 30 + 20;
    const H = bh + 80;
    const acIdx = f.accent == null ? n - 1 : f.accent;
    let s = '';
    items.forEach((it, i) => {
      const x = 10 + i * (w + gap);
      const cx = x + w / 2;
      s += box(x, 40, w, bh, i === acIdx);
      heads[i].forEach((ln, j) => {
        s += txt(cx, (hasSub ? 84 : 40 + bh / 2 - (heads[i].length - 1) * 15 + 7) + j * 30, ln, 21, i === acIdx ? AC : INK, { bold: true });
      });
      subs[i].forEach((ln, j) => { s += txt(cx, 84 + maxHead * 30 + j * 27, ln, 19, SUB); });
      if (i < n - 1) s += arrow(x + w + 8, 40 + bh / 2, x + w + gap - 8);
    });
    return wrap(H, s);
  };
  KINDS.arrowsteps = KINDS.flow;

  /* ---- bars: 横棒(伸びるアニメ付き)。value は相対値 ---- */
  KINDS.bars = function (f) {
    const items = f.items.slice(0, 5);
    const H = items.length * 74 + 30;
    const max = Math.max(...items.map(it => +it.value || 0)) || 1;
    let acIdx = f.accent;
    if (acIdx == null) acIdx = items.findIndex(it => +it.value === max);
    let s = '';
    items.forEach((it, i) => {
      const y = 30 + i * 74;
      const bw = Math.max(30, Math.round((+it.value / max) * 640));
      const growCls = i === 0 ? 'grow' : i === 1 ? 'grow g2' : i === 2 ? 'grow g3' : 'grow g3';
      s += txt(300, y + 26, it.label, 21, i === acIdx ? AC : INK, { anchor: 'end', bold: i === acIdx });
      s += `<rect class="${growCls}" x="330" y="${y}" width="${bw}" height="34" rx="4" fill="${i === acIdx ? AC : '#E4E4E8'}"/>`;
      s += txt(340 + bw + 14, y + 26, (it.disp != null ? it.disp : it.value) + (f.suffix || ''), 20, SUB, { anchor: 'start' });
      if (it.note) {
        // 右端で見切れないようにクランプ
        const nx = Math.min(340 + bw + 14, 1132 - [...String(it.note)].length * 19);
        s += txt(Math.max(80, nx), y + 52, it.note, 19, FAINT, { anchor: 'start' });
      }
    });
    return wrap(H, s);
  };

  /* ---- matrix: 2×2 マトリクス ---- */
  KINDS.matrix = function (f) {
    const H = 440;
    const cx = 570, cy = 220;
    const qw = 470, qh = 160;
    const pos = [[cx - qw - 20, cy - qh - 18], [cx + 20, cy - qh - 18], [cx - qw - 20, cy + 18], [cx + 20, cy + 18]];
    let s = `<line x1="${cx}" y1="20" x2="${cx}" y2="${H - 40}" stroke="${BORDER}" stroke-width="2"/>` +
            matrixHLine(cy, f);
    (f.quads || []).slice(0, 4).forEach((q, i) => {
      const accent = f.accent === i;
      const [x, y] = pos[i];
      s += box(x, y, qw, qh, accent);
      s += txt(x + qw / 2, y + 58, q.head, 21, accent ? AC : INK, { bold: true });
      wrapLines(q.sub, Math.floor((qw - 28) / 19), 2).forEach((ln, j) => { s += txt(x + qw / 2, y + 96 + j * 28, ln, 19, SUB); });
    });
    if (f.x) { s += '<g class="axlab">' + txt(66, cy + 7, f.x[0], 19, FAINT, { anchor: 'start' }) + txt(1074, cy + 7, f.x[1], 19, FAINT, { anchor: 'end' }) + '</g>'; }
    if (f.y) { s += '<g class="axlab">' + txt(cx, H - 12, f.y[0], 19, FAINT) + txt(cx, 30, f.y[1], 19, FAINT) + '</g>'; }
    return wrap(H, s);
  };
  // 横軸線は端ラベルの手前で止める(ラベルを線が貫通しないように)
  const matrixHLine = (cy, f) => {
    const x1 = f.x ? 66 + [...String(f.x[0])].length * 19 + 14 : 60;
    const x2 = f.x ? 1074 - [...String(f.x[1])].length * 19 - 14 : 1080;
    return `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${BORDER}" stroke-width="2"/>`;
  };

  /* ---- layers: 階層(上から順)。shape:'pyramid' で幅が狭まる ---- */
  KINDS.layers = function (f) {
    const items = f.items.slice(0, 5);
    const n = items.length;
    const lh = 82, gapY = 10;
    const H = n * (lh + gapY) + 40;
    let s = '';
    items.forEach((it, i) => {
      const shrink = f.shape === 'pyramid' ? (n - 1 - i) * 90 : 0;
      const x = 120 + shrink, w = 900 - shrink * 2;
      const y = 24 + i * (lh + gapY);
      const accent = f.accent === i;
      s += box(x, y, w, lh, accent);
      s += txt(570, y + (it.sub ? 36 : 50), it.head, 21, accent ? AC : INK, { bold: true });
      if (it.sub) s += txt(570, y + 64, wrapLines(it.sub, Math.floor((w - 30) / 19), 1)[0], 19, SUB);
    });
    return wrap(H, s);
  };

  /* ---- timeline: 時系列(横軸+ドット) ---- */
  KINDS.timeline = function (f) {
    const items = f.items.slice(0, 6);
    const n = items.length;
    const H = 250;
    const y = 130;
    const step = 980 / Math.max(1, n - 1);
    const acIdx = f.accent == null ? n - 1 : f.accent;
    let s = `<line x1="60" y1="${y}" x2="1096" y2="${y}" stroke="${BORDER}" stroke-width="3"/>` +
            `<polygon points="1096,${y - 8} 1112,${y} 1096,${y + 8}" fill="${BORDER}"/>`;
    items.forEach((it, i) => {
      const x = n === 1 ? 570 : 80 + i * step;
      const accent = i === acIdx;
      s += accent
        ? `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="${AC}" stroke-width="2" opacity=".4"/><circle cx="${x}" cy="${y}" r="10" fill="${AC}"/>`
        : `<circle cx="${x}" cy="${y}" r="8" fill="${WHITE}" stroke="${FAINT}" stroke-width="2.5"/>`;
      s += txt(x, y - 34, it.date, 19, FAINT);
      lines(it.label).slice(0, 2).forEach((ln, j) => {
        const size = accent ? 21 : 20;
        // 端のラベルが見切れないよう中心座標をクランプ
        const half = [...String(ln)].length * size / 2;
        const tx = Math.min(Math.max(x, half + 8), 1132 - half);
        s += txt(tx, y + 44 + j * 26, ln, size, accent ? AC : INK, { bold: accent });
      });
    });
    return wrap(H, s);
  };

  /* ---- cycle: 循環ループ(3〜5ノード) ---- */
  KINDS.cycle = function (f) {
    const items = f.items.slice(0, 5);
    const n = items.length;
    const H = 430;
    const cx = 570, cy = 210, r = 140;
    let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${BORDER}" stroke-width="2" stroke-dasharray="8 7"/>`;
    // 回転方向の矢印(ノード間の中間角に配置)
    for (let i = 0; i < n; i++) {
      const a = (-90 + (i + 0.5) * 360 / n) * Math.PI / 180;
      const ax = cx + r * Math.cos(a), ay = cy + r * Math.sin(a);
      const t = a + Math.PI / 2; // 接線方向
      const p = (dx, dy) => `${(ax + dx).toFixed(1)},${(ay + dy).toFixed(1)}`;
      const c = Math.cos(t), sn = Math.sin(t);
      s += `<polygon points="${p(12 * c, 12 * sn)} ${p(-7 * sn - 7 * c, 7 * c - 7 * sn)} ${p(7 * sn - 7 * c, -7 * c - 7 * sn)}" fill="${FAINT}"/>`;
    }
    items.forEach((it, i) => {
      const a = (-90 + i * 360 / n) * Math.PI / 180;
      const x = cx + (r + 40) * Math.cos(a) * 1.45;
      const y = cy + (r + 26) * Math.sin(a);
      const accent = f.accent === i;
      const bw = 240, bh = 60;
      s += box(x - bw / 2, y - bh / 2, bw, bh, accent);
      s += txt(x, y + 7, it.head, 20, accent ? AC : INK, { bold: true });
    });
    if (f.center) {
      lines(f.center).slice(0, 2).forEach((ln, j) => { s += txt(cx, cy + j * 30 - (lines(f.center).length > 1 ? 8 : 7), ln, 20, AC, { bold: true }); });
    }
    return wrap(H, s);
  };

  /* ---- axis: スペクトラム(軸名は両端の上・項目ラベルは下) ---- */
  KINDS.axis = function (f) {
    const H = 230;
    const y = 110;
    let s = `<line x1="90" y1="${y}" x2="1050" y2="${y}" stroke="${BORDER}" stroke-width="3"/>` +
      `<polygon points="104,${y - 9} 86,${y} 104,${y + 9}" fill="${BORDER}"/>` +
      `<polygon points="1036,${y - 9} 1054,${y} 1036,${y + 9}" fill="${BORDER}"/>` +
      txt(86, y - 30, f.left, 20, SUB, { anchor: 'start', bold: true }) +
      txt(1054, y - 30, f.right, 20, SUB, { anchor: 'end', bold: true });
    (f.items || []).slice(0, 5).forEach((it, i) => {
      const x = 120 + (900 * Math.min(100, Math.max(0, +it.pos)) / 100);
      const accent = !!it.accent;
      s += accent
        ? `<circle cx="${x}" cy="${y}" r="11" fill="${AC}"/>`
        : `<circle cx="${x}" cy="${y}" r="8" fill="${WHITE}" stroke="${FAINT}" stroke-width="2.5"/>`;
      s += txt(x, y + 48, it.label, 20, accent ? AC : INK, { bold: accent });
    });
    return wrap(H, s);
  };

  /* ---- venn: 2円の重なり ----
     重なり(レンズ)は幅が狭いので、中央ラベルは短く折り返して収める */
  KINDS.venn = function (f) {
    const H = 380;
    const cy = 185;
    const r = 168, d = 190; // 円間距離を狭めてレンズ幅(2r-d=146px)を確保
    const c1 = 570 - d / 2, c2 = 570 + d / 2;
    const half = Math.round(Math.sqrt(r * r - (d / 2) * (d / 2)));
    let s = `<circle cx="${c1}" cy="${cy}" r="${r}" fill="${PANEL}" stroke="${BORDER}" stroke-width="2" opacity=".85"/>` +
            `<circle cx="${c2}" cy="${cy}" r="${r}" fill="${PANEL}" stroke="${BORDER}" stroke-width="2" opacity=".85"/>` +
            `<path d="M 570 ${cy - half} A ${r} ${r} 0 0 1 570 ${cy + half} A ${r} ${r} 0 0 1 570 ${cy - half} Z" fill="${WHITE}" opacity=".5" stroke="${AC}" stroke-width="2"/>`;
    s += txt(c1 - 95, cy + 7, f.a, 21, INK, { bold: true });
    s += txt(c2 + 95, cy + 7, f.b, 21, INK, { bold: true });
    const ov = [];
    lines(f.overlap).forEach(ln => {
      for (const w of wrapLines(ln, 7, 3)) { if (ov.length < 3) ov.push(w); }
    });
    ov.forEach((ln, j) => { s += txt(570, cy + 8 + j * 26 - (ov.length - 1) * 13, ln, 19, AC, { bold: true }); });
    return wrap(H, s);
  };

  /* ---- funnel: 絞り込み(上から狭まる) ---- */
  KINDS.funnel = function (f) {
    const items = f.items.slice(0, 4);
    const n = items.length;
    const lh = 76, gapY = 10;
    const H = n * (lh + gapY) + 40;
    let s = '';
    items.forEach((it, i) => {
      const w = 920 - i * (520 / Math.max(1, n - 1));
      const x = 570 - w / 2;
      const y = 24 + i * (lh + gapY);
      const accent = i === n - 1;
      s += box(x, y, w, lh, accent);
      s += txt(570, y + (it.sub ? 34 : 47), it.head, 20, accent ? AC : INK, { bold: true });
      if (it.sub) s += txt(570, y + 60, wrapLines(it.sub, Math.floor((w - 30) / 19), 1)[0], 19, SUB);
    });
    return wrap(H, s);
  };

  /* ---- curve: 関数グラフ・曲線(点列は0〜100の正規化座標) ---- */
  KINDS.curve = function (f) {
    const H = 380;
    const ox = 120, oy = 310, w = 880, h = 250;
    const X = x => ox + (x / 100) * w;
    const Y = y => oy - (y / 100) * h;
    let s = `<line x1="${ox}" y1="${oy}" x2="${ox + w + 30}" y2="${oy}" stroke="${BORDER}" stroke-width="2.5"/>` +
      `<polygon points="${ox + w + 30},${oy - 8} ${ox + w + 46},${oy} ${ox + w + 30},${oy + 8}" fill="${BORDER}"/>` +
      `<line x1="${ox}" y1="${oy}" x2="${ox}" y2="${oy - h - 26}" stroke="${BORDER}" stroke-width="2.5"/>` +
      `<polygon points="${ox - 8},${oy - h - 26} ${ox},${oy - h - 42} ${ox + 8},${oy - h - 26}" fill="${BORDER}"/>`;
    if (f.x) s += txt(ox + w + 40, oy + 34, f.x, 19, SUB, { anchor: 'end' });
    if (f.y) s += txt(ox - 14, oy - h - 30, f.y, 19, SUB, { anchor: 'start' });
    const labelQ = [];
    (f.series || []).slice(0, 3).forEach((sr, i) => {
      const accent = sr.accent != null ? sr.accent : i === 0;
      const color = accent ? AC : (i === 1 ? AC2 : FAINT);
      const pts = sr.points.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
      s += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3.5"${sr.dash ? ' stroke-dasharray="9 7"' : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
      if (sr.label) {
        // labelAt=アンカーにする点のindex(既定は終点)、labelDx/labelDy=手動オフセット
        const ai = sr.labelAt != null ? Math.max(0, Math.min(sr.points.length - 1, sr.labelAt)) : sr.points.length - 1;
        const [lx, ly] = sr.points[ai];
        const half = [...String(sr.label)].length * 19 / 2;
        labelQ.push({ x: Math.min(X(lx) + 14 + (sr.labelDx || 0) + half, 1132 - half), y: Y(ly) + 6 + (sr.labelDy || 0), label: sr.label, color, bold: accent });
      }
    });
    // 線末ラベル同士の縦の重なりを自動回避(最低28px間隔・x軸に乗る場合は全体を上へ)
    labelQ.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labelQ.length; i++) {
      if (labelQ[i].y - labelQ[i - 1].y < 28) labelQ[i].y = labelQ[i - 1].y + 28;
    }
    if (labelQ.length && labelQ[labelQ.length - 1].y > oy - 10) {
      const lift = labelQ[labelQ.length - 1].y - (oy - 10);
      labelQ.forEach(L => { L.y -= lift; });
    }
    labelQ.forEach(L => { s += txt(L.x, L.y, L.label, 19, L.color, { bold: L.bold }); });
    (f.marks || []).slice(0, 4).forEach(mk => {
      s += `<circle cx="${X(mk.x)}" cy="${Y(mk.y)}" r="8" fill="${AC}"/>`;
      if (mk.label) s += txt(X(mk.x), Y(mk.y) - 18, mk.label, 19, INK);
      if (mk.drop) s += `<line x1="${X(mk.x)}" y1="${Y(mk.y)}" x2="${X(mk.x)}" y2="${oy}" stroke="${BORDER}" stroke-width="2" stroke-dasharray="5 5"/>`;
    });
    return wrap(H, s);
  };

  /* ---- graph: 有向グラフ(ノードは0〜100の正規化座標で自由配置) ---- */
  KINDS.graph = function (f) {
    const H = 400;
    const X = x => 60 + (x / 100) * 1020;
    const Y = y => 40 + (y / 100) * 320;
    const nodes = {};
    (f.nodes || []).forEach(n => { nodes[n.id] = n; });
    const halfW = n => n.dot ? 18 : Math.max(50, [...String(n.label)].length * 10 + 22);
    const halfH = n => n.dot ? 18 : 27;
    let s = '';
    (f.edges || []).forEach(e => {
      const a = nodes[e.from], b = nodes[e.to];
      if (!a || !b) return;
      const x1 = X(a.x), y1 = Y(a.y), x2 = X(b.x), y2 = Y(b.y);
      const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      // ノードの縁までエッジを詰める(箱/円の半径ぶん)
      const m1 = Math.min(halfW(a) / Math.abs(ux || 0.001), halfH(a) / Math.abs(uy || 0.001));
      const m2 = Math.min(halfW(b) / Math.abs(ux || 0.001), halfH(b) / Math.abs(uy || 0.001));
      const sx = x1 + ux * Math.min(m1 + 4, d / 2), sy = y1 + uy * Math.min(m1 + 4, d / 2);
      const ex = x2 - ux * Math.min(m2 + 6, d / 2), ey = y2 - uy * Math.min(m2 + 6, d / 2);
      const color = e.accent ? AC : FAINT;
      s += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(ex - ux * 12).toFixed(1)}" y2="${(ey - uy * 12).toFixed(1)}" stroke="${color}" stroke-width="2.5"${e.dash ? ' stroke-dasharray="7 6"' : ''}/>`;
      const p = (ox2, oy2) => `${(ex + ox2).toFixed(1)},${(ey + oy2).toFixed(1)}`;
      s += `<polygon points="${p(-12 * ux - 6 * uy, -12 * uy + 6 * ux)} ${p(0, 0)} ${p(-12 * ux + 6 * uy, -12 * uy - 6 * ux)}" fill="${color}"/>`;
      if (e.both) {
        const q = (ox2, oy2) => `${(sx + ox2).toFixed(1)},${(sy + oy2).toFixed(1)}`;
        s += `<polygon points="${q(12 * ux - 6 * uy, 12 * uy + 6 * ux)} ${q(0, 0)} ${q(12 * ux + 6 * uy, 12 * uy - 6 * ux)}" fill="${color}"/>`;
      }
      if (e.label) s += txt((sx + ex) / 2, (sy + ey) / 2 - 12, e.label, 19, SUB);
    });
    (f.nodes || []).forEach(n => {
      const x = X(n.x), y = Y(n.y);
      if (n.dot) {
        s += `<circle cx="${x}" cy="${y}" r="17" fill="${n.accent ? WHITE : PANEL}" stroke="${n.accent ? AC : BORDER}" stroke-width="${n.accent ? 3 : 2}"/>`;
        s += txt(x, y + (n.labelBelow === false ? -30 : 42), n.label, 19, n.accent ? AC : INK, { bold: !!n.accent });
      } else {
        const hw = halfW(n);
        s += `<rect x="${x - hw}" y="${y - 27}" width="${hw * 2}" height="54" rx="10" fill="${n.accent ? WHITE : PANEL}" stroke="${n.accent ? AC : BORDER}"${n.accent ? ' stroke-width="2.5"' : ' stroke-width="2"'}/>`;
        s += txt(x, y + 7, n.label, 20, n.accent ? AC : INK, { bold: !!n.accent });
      }
    });
    return wrap(H, s);
  };

  /* ---- custom: 職人待ちの仮置き ---- */
  KINDS.custom = function (f) {
    const H = 280;
    return wrap(H,
      `<rect x="60" y="30" width="1020" height="220" rx="12" fill="${WHITE}" stroke="${AC}" stroke-width="2" stroke-dasharray="10 8"/>` +
      txt(570, 110, '図解 準備中(職人による作図に差し替え予定)', 22, AC, { bold: true }) +
      txt(570, 160, 'ブリーフ: ' + (f.brief || '(未記入)'), 19, SUB));
  };

  /* ============================================================
     縦型(ポートレート)テンプレ — モバイル教科書用
     viewBox幅 520 固定・フォント19px以上。横1140の縮小では文字が
     読めないため、縦積みに再レイアウトする。
     graph/custom/raw svg(svgPortrait無し)は非対応 = null を返し、
     呼び出し側は横版のスケール表示(+ライトボックス)に落とす。
     ============================================================ */
  const PW = 520;
  const pwrap = (h, inner) => `<svg viewBox="0 0 ${PW} ${h}" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">${inner}</svg>`;
  // wrapLinesはmaxLinesに達すると残り全文を最終行に入れるため、幅の狭い縦型では
  // 最終行がはみ出しうる。行数を増やしつつ、超過行は文字数で強制分割する
  const hardWrap = (v, maxChars, maxLines) => {
    const out = [];
    for (const ln of wrapLines(v, maxChars, maxLines)) {
      let s = [...ln];
      while (s.length > maxChars && out.length < maxLines - 1) {
        out.push(s.slice(0, maxChars).join(''));
        s = s.slice(maxChars);
      }
      out.push(s.join(''));
      if (out.length >= maxLines) break;
    }
    return out.slice(0, maxLines);
  };
  const varrow = (y1, x, y2) =>
    `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2 - 14}" stroke="${FAINT}" stroke-width="3"/>` +
    `<polygon points="${x - 8},${y2 - 14} ${x},${y2} ${x + 8},${y2 - 14}" fill="${FAINT}"/>`;

  const PKINDS = {};

  /* compare: 左右パネル → 上下パネル(上=サブ、下=主役) */
  PKINDS.compare = function (f) {
    const panel = (o, y, accent) => {
      const head = wrapLines(o.head, 22, 1)[0];
      const sub = hardWrap(o.sub, 22, 4);
      const hh = 56 + sub.length * 30 + (o.foot ? 60 : 8);
      let s = box(10, y, 500, hh, accent);
      s += txt(260, y + 40, head, 21, accent ? AC : AC2, { bold: true });
      sub.forEach((ln, i) => { s += txt(260, y + 78 + i * 30, ln, 20, INK); });
      if (o.foot) {
        const fy = y + 56 + sub.length * 30;
        s += `<rect x="30" y="${fy}" width="460" height="44" rx="8" fill="${accent ? PANEL : WHITE}" stroke="${BORDER}"/>`;
        s += txt(260, fy + 29, wrapLines(o.foot, 23, 1)[0], 19, accent ? AC : SUB, { bold: !!accent });
      }
      return { s, hh };
    };
    const p1 = panel(f.left, 16, false);
    const p2 = panel(f.right, 16 + p1.hh + 18, true);
    return pwrap(16 + p1.hh + 18 + p2.hh + 16, p1.s + p2.s);
  };

  /* flow / arrowsteps: 横並び → 縦積み+下向き矢印 */
  PKINDS.flow = function (f) {
    const items = f.items.slice(0, 5);
    const acIdx = f.accent == null ? items.length - 1 : f.accent;
    const w = 460, x = 30, cx = 260;
    let y = 16, s = '';
    items.forEach((it, i) => {
      const heads = hardWrap(it.head, 20, 2);
      const subs = hardWrap(it.sub, 23, 4);
      const bh = 22 + heads.length * 30 + (subs.length ? subs.length * 26 + 10 : 6);
      if (i > 0) { s += varrow(y + 6, cx, y + 40); y += 48; }
      s += box(x, y, w, bh, i === acIdx);
      heads.forEach((ln, j) => { s += txt(cx, y + 38 + j * 30, ln, 21, i === acIdx ? AC : INK, { bold: true }); });
      subs.forEach((ln, j) => { s += txt(cx, y + 38 + heads.length * 30 + 4 + j * 26, ln, 19, SUB); });
      y += bh;
    });
    return pwrap(y + 16, s);
  };
  PKINDS.arrowsteps = PKINDS.flow;

  /* bars: ラベルをバーの上に置いて幅520に収める */
  PKINDS.bars = function (f) {
    const items = f.items.slice(0, 5);
    const max = Math.max(...items.map(it => +it.value || 0)) || 1;
    let acIdx = f.accent;
    if (acIdx == null) acIdx = items.findIndex(it => +it.value === max);
    let y = 14, s = '';
    items.forEach((it, i) => {
      const accent = i === acIdx;
      s += txt(20, y + 20, wrapLines(it.label, 24, 1)[0], 20, accent ? AC : INK, { anchor: 'start', bold: accent });
      const bw = Math.max(24, Math.round((+it.value / max) * 340));
      s += `<rect x="20" y="${y + 32}" width="${bw}" height="30" rx="4" fill="${accent ? AC : '#E4E4E8'}"/>`;
      const disp = (it.disp != null ? it.disp : it.value) + (f.suffix || '');
      const vx = Math.min(20 + bw + 12, PW - 8 - [...String(disp)].length * 19);
      s += txt(vx, y + 54, disp, 19, SUB, { anchor: 'start' });
      if (it.note) s += txt(20, y + 88, wrapLines(it.note, 25, 1)[0], 19, FAINT, { anchor: 'start' });
      y += it.note ? 104 : 78;
    });
    return pwrap(y + 8, s);
  };

  /* matrix: 2×2を維持したままコンパクト化 */
  PKINDS.matrix = function (f) {
    const qw = 230, gap = 14;
    const quads = (f.quads || []).slice(0, 4);
    const heads = quads.map(q => hardWrap(q.head, 10, 2));
    const subs = quads.map(q => hardWrap(q.sub, 11, 5));
    const maxHead = Math.max(...heads.map(a => a.length), 1);
    const maxSub = Math.max(...subs.map(a => a.length), 0);
    const qh = 30 + maxHead * 27 + (maxSub ? maxSub * 24 + 8 : 0);
    const cx = 260;
    const top = 40;
    const cy = top + qh + gap / 2;
    const H = top + 2 * qh + gap + 44;
    const pos = [[cx - qw - 8, top], [cx + 8, top], [cx - qw - 8, top + qh + gap], [cx + 8, top + qh + gap]];
    const px1 = f.x ? 12 + [...String(f.x[0])].length * 19 + 12 : 8;
    const px2 = f.x ? 508 - [...String(f.x[1])].length * 19 - 12 : 512;
    let s = `<line x1="${cx}" y1="${top - 12}" x2="${cx}" y2="${H - 32}" stroke="${BORDER}" stroke-width="2"/>` +
            `<line x1="${px1}" y1="${cy}" x2="${px2}" y2="${cy}" stroke="${BORDER}" stroke-width="2"/>`;
    quads.forEach((q, i) => {
      const accent = f.accent === i;
      const [x, y] = pos[i];
      s += box(x, y, qw, qh, accent);
      heads[i].forEach((ln, j) => { s += txt(x + qw / 2, y + 34 + j * 27, ln, 20, accent ? AC : INK, { bold: true }); });
      subs[i].forEach((ln, j) => { s += txt(x + qw / 2, y + 34 + heads[i].length * 27 + 2 + j * 24, ln, 19, SUB); });
    });
    if (f.x) { s += '<g class="axlab">' + txt(12, cy + 7, f.x[0], 19, FAINT, { anchor: 'start' }) + txt(508, cy + 7, f.x[1], 19, FAINT, { anchor: 'end' }) + '</g>'; }
    if (f.y) { s += '<g class="axlab">' + txt(cx, 20, f.y[1], 19, FAINT) + txt(cx, H - 8, f.y[0], 19, FAINT) + '</g>'; }
    return pwrap(H, s);
  };

  /* layers: 幅を520に合わせて縦積み */
  PKINDS.layers = function (f) {
    const items = f.items.slice(0, 5);
    const n = items.length;
    let y = 16, s = '';
    items.forEach((it, i) => {
      const shrink = f.shape === 'pyramid' ? (n - 1 - i) * 40 : 0;
      const x = 30 + shrink, w = 460 - shrink * 2;
      const subs = it.sub ? hardWrap(it.sub, Math.max(6, Math.floor((w - 24) / 19)), 3) : [];
      const lh = 46 + subs.length * 25;
      const accent = f.accent === i;
      s += box(x, y, w, lh, accent);
      s += txt(260, y + (subs.length ? 32 : lh / 2 + 7), wrapLines(it.head, Math.max(6, Math.floor((w - 24) / 21)), 1)[0], 21, accent ? AC : INK, { bold: true });
      subs.forEach((ln, j) => { s += txt(260, y + 58 + j * 25, ln, 19, SUB); });
      y += lh + 10;
    });
    return pwrap(y + 6, s);
  };

  /* timeline: 縦タイムライン(左に軸、右に日付+ラベル) */
  PKINDS.timeline = function (f) {
    const items = f.items.slice(0, 6);
    const n = items.length;
    const acIdx = f.accent == null ? n - 1 : f.accent;
    const lx = 56;
    const rows = items.map(it => ({ date: it.date, labels: lines(it.label).slice(0, 2).map(ln => wrapLines(ln, 20, 1)[0]) }));
    let y = 44, s = '', dots = [];
    rows.forEach((r, i) => {
      const accent = i === acIdx;
      dots.push({ y, accent });
      s += txt(84, y - 12, r.date, 19, FAINT, { anchor: 'start' });
      r.labels.forEach((ln, j) => { s += txt(84, y + 14 + j * 27, ln, accent ? 21 : 20, accent ? AC : INK, { anchor: 'start', bold: accent }); });
      y += 46 + r.labels.length * 27;
    });
    const H = y + 14;
    let axis = `<line x1="${lx}" y1="20" x2="${lx}" y2="${H - 32}" stroke="${BORDER}" stroke-width="3"/>` +
               `<polygon points="${lx - 8},${H - 32} ${lx},${H - 16} ${lx + 8},${H - 32}" fill="${BORDER}"/>`;
    dots.forEach(d => {
      axis += d.accent
        ? `<circle cx="${lx}" cy="${d.y}" r="14" fill="none" stroke="${AC}" stroke-width="2" opacity=".4"/><circle cx="${lx}" cy="${d.y}" r="9" fill="${AC}"/>`
        : `<circle cx="${lx}" cy="${d.y}" r="7" fill="${WHITE}" stroke="${FAINT}" stroke-width="2.5"/>`;
    });
    return pwrap(H, axis + s);
  };

  /* cycle: 円は維持して半径と箱を縮める(見出しは2行まで) */
  PKINDS.cycle = function (f) {
    const items = f.items.slice(0, 5);
    const n = items.length;
    const cx = 260, cy = 240, r = 108;
    const H = 480;
    let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${BORDER}" stroke-width="2" stroke-dasharray="8 7"/>`;
    for (let i = 0; i < n; i++) {
      const a = (-90 + (i + 0.5) * 360 / n) * Math.PI / 180;
      const ax = cx + r * Math.cos(a), ay = cy + r * Math.sin(a);
      const t = a + Math.PI / 2;
      const p = (dx, dy) => `${(ax + dx).toFixed(1)},${(ay + dy).toFixed(1)}`;
      const c = Math.cos(t), sn = Math.sin(t);
      s += `<polygon points="${p(11 * c, 11 * sn)} ${p(-6 * sn - 6 * c, 6 * c - 6 * sn)} ${p(6 * sn - 6 * c, -6 * c - 6 * sn)}" fill="${FAINT}"/>`;
    }
    items.forEach((it, i) => {
      const a = (-90 + i * 360 / n) * Math.PI / 180;
      const x = cx + (r + 52) * Math.cos(a) * 1.18;
      const yy = cy + (r + 44) * Math.sin(a);
      const accent = f.accent === i;
      const heads = wrapLines(it.head, 10, 2);
      const bw = 196, bh = heads.length > 1 ? 74 : 50;
      const bx = Math.min(Math.max(x - bw / 2, 6), PW - bw - 6);
      s += box(bx, yy - bh / 2, bw, bh, accent);
      heads.forEach((ln, j) => { s += txt(bx + bw / 2, yy - (heads.length - 1) * 12 + 6 + j * 25, ln, 19, accent ? AC : INK, { bold: true }); });
    });
    if (f.center) {
      lines(f.center).slice(0, 2).forEach((ln, j, arr) => { s += txt(cx, cy + j * 27 - (arr.length > 1 ? 8 : 7), wrapLines(ln, 9, 1)[0], 19, AC, { bold: true }); });
    }
    return pwrap(H, s);
  };

  /* axis: 横スペクトラム → 縦(上=left・下=right) */
  PKINDS.axis = function (f) {
    const lx = 64;
    const H = 340;
    const top = 56, bottom = H - 56;
    let s = `<line x1="${lx}" y1="${top}" x2="${lx}" y2="${bottom}" stroke="${BORDER}" stroke-width="3"/>` +
      `<polygon points="${lx - 8},${top + 14} ${lx},${top - 2} ${lx + 8},${top + 14}" fill="${BORDER}"/>` +
      `<polygon points="${lx - 8},${bottom - 14} ${lx},${bottom + 2} ${lx + 8},${bottom - 14}" fill="${BORDER}"/>` +
      txt(lx, top - 20, wrapLines(f.left, 12, 1)[0], 20, SUB, { bold: true, anchor: 'start' }) +
      txt(lx, bottom + 32, wrapLines(f.right, 12, 1)[0], 20, SUB, { bold: true, anchor: 'start' });
    const marks = (f.items || []).slice(0, 5).map(it => ({
      y: top + 20 + ((bottom - 20) - (top + 20)) * Math.min(100, Math.max(0, +it.pos)) / 100,
      label: wrapLines(it.label, 20, 1)[0],
      accent: !!it.accent,
    }));
    marks.sort((a, b) => a.y - b.y);
    for (let i = 1; i < marks.length; i++) {
      if (marks[i].y - marks[i - 1].y < 34) marks[i].y = marks[i - 1].y + 34;
    }
    marks.forEach(mk => {
      s += mk.accent
        ? `<circle cx="${lx}" cy="${mk.y}" r="10" fill="${AC}"/>`
        : `<circle cx="${lx}" cy="${mk.y}" r="7" fill="${WHITE}" stroke="${FAINT}" stroke-width="2.5"/>`;
      s += txt(lx + 28, mk.y + 7, mk.label, 20, mk.accent ? AC : INK, { anchor: 'start', bold: mk.accent });
    });
    return pwrap(H, s);
  };

  /* venn: 2円を縦に重ねる */
  PKINDS.venn = function (f) {
    const cx = 260, r = 128;
    const c1 = 170, c2 = 302, mid = (c1 + c2) / 2;
    const half = Math.sqrt(r * r - ((c2 - c1) / 2) * ((c2 - c1) / 2));
    let s = `<circle cx="${cx}" cy="${c1}" r="${r}" fill="${PANEL}" stroke="${BORDER}" stroke-width="2" opacity=".85"/>` +
            `<circle cx="${cx}" cy="${c2}" r="${r}" fill="${PANEL}" stroke="${BORDER}" stroke-width="2" opacity=".85"/>` +
            `<path d="M ${cx - half} ${mid} A ${r} ${r} 0 0 1 ${cx + half} ${mid} A ${r} ${r} 0 0 1 ${cx - half} ${mid} Z" fill="${WHITE}" opacity=".5" stroke="${AC}" stroke-width="2"/>`;
    s += txt(cx, c1 - 40, wrapLines(f.a, 14, 1)[0], 21, INK, { bold: true });
    s += txt(cx, c2 + 52, wrapLines(f.b, 14, 1)[0], 21, INK, { bold: true });
    lines(f.overlap).slice(0, 2).forEach((ln, j, arr) => { s += txt(cx, mid + 8 + j * 27 - (arr.length > 1 ? 13 : 0), wrapLines(ln, 12, 1)[0], 20, AC, { bold: true }); });
    return pwrap(c2 + r + 40, s);
  };

  /* funnel: 幅を縮めて縦積み */
  PKINDS.funnel = function (f) {
    const items = f.items.slice(0, 4);
    const n = items.length;
    let y = 16, s = '';
    items.forEach((it, i) => {
      const w = 460 - i * (240 / Math.max(1, n - 1));
      const x = 260 - w / 2;
      const subs = it.sub ? hardWrap(it.sub, Math.max(6, Math.floor((w - 24) / 19)), 3) : [];
      const lh = 44 + subs.length * 25;
      const accent = i === n - 1;
      s += box(x, y, w, lh, accent);
      s += txt(260, y + (subs.length ? 30 : lh / 2 + 7), wrapLines(it.head, Math.max(6, Math.floor((w - 24) / 20)), 1)[0], 20, accent ? AC : INK, { bold: true });
      subs.forEach((ln, j) => { s += txt(260, y + 55 + j * 25, ln, 19, SUB); });
      y += lh + 10;
    });
    return pwrap(y + 6, s);
  };

  /* curve: プロット領域を520幅に再構成 */
  PKINDS.curve = function (f) {
    const H = 400;
    const ox = 56, oy = 320, w = 396, h = 240;
    const X = x => ox + (x / 100) * w;
    const Y = y => oy - (y / 100) * h;
    let s = `<line x1="${ox}" y1="${oy}" x2="${ox + w + 20}" y2="${oy}" stroke="${BORDER}" stroke-width="2.5"/>` +
      `<polygon points="${ox + w + 20},${oy - 8} ${ox + w + 34},${oy} ${ox + w + 20},${oy + 8}" fill="${BORDER}"/>` +
      `<line x1="${ox}" y1="${oy}" x2="${ox}" y2="${oy - h - 22}" stroke="${BORDER}" stroke-width="2.5"/>` +
      `<polygon points="${ox - 8},${oy - h - 22} ${ox},${oy - h - 36} ${ox + 8},${oy - h - 22}" fill="${BORDER}"/>`;
    if (f.x) s += txt(ox + w + 30, oy + 32, wrapLines(f.x, 12, 1)[0], 19, SUB, { anchor: 'end' });
    if (f.y) s += txt(ox - 10, oy - h - 32, wrapLines(f.y, 12, 1)[0], 19, SUB, { anchor: 'start' });
    const labelQ = [];
    (f.series || []).slice(0, 3).forEach((sr, i) => {
      const accent = sr.accent != null ? sr.accent : i === 0;
      const color = accent ? AC : (i === 1 ? AC2 : FAINT);
      const pts = sr.points.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
      s += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3.5"${sr.dash ? ' stroke-dasharray="9 7"' : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
      if (sr.label) {
        const lab = wrapLines(sr.label, 10, 1)[0];
        const ai = sr.labelAt != null ? Math.max(0, Math.min(sr.points.length - 1, sr.labelAt)) : sr.points.length - 1;
        const [lx, ly] = sr.points[ai];
        const half2 = [...String(lab)].length * 19 / 2;
        labelQ.push({ x: Math.min(X(lx) + 10 + (sr.labelDx || 0) * 0.46 + half2, PW - 6 - half2), y: Y(ly) + 6 + (sr.labelDy || 0) * 0.46, label: lab, color, bold: accent });
      }
    });
    labelQ.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labelQ.length; i++) {
      if (labelQ[i].y - labelQ[i - 1].y < 28) labelQ[i].y = labelQ[i - 1].y + 28;
    }
    if (labelQ.length && labelQ[labelQ.length - 1].y > oy - 10) {
      const lift = labelQ[labelQ.length - 1].y - (oy - 10);
      labelQ.forEach(L => { L.y -= lift; });
    }
    labelQ.forEach(L => { s += txt(L.x, L.y, L.label, 19, L.color, { bold: L.bold }); });
    (f.marks || []).slice(0, 4).forEach(mk => {
      s += `<circle cx="${X(mk.x)}" cy="${Y(mk.y)}" r="7" fill="${AC}"/>`;
      if (mk.label) {
        const lab = wrapLines(mk.label, 12, 1)[0];
        const half2 = [...String(lab)].length * 19 / 2;
        const tx = Math.min(Math.max(X(mk.x), half2 + 6), PW - 6 - half2);
        s += txt(tx, Y(mk.y) - 16, lab, 19, INK);
      }
      if (mk.drop) s += `<line x1="${X(mk.x)}" y1="${Y(mk.y)}" x2="${X(mk.x)}" y2="${oy}" stroke="${BORDER}" stroke-width="2" stroke-dasharray="5 5"/>`;
    });
    return pwrap(H, s);
  };

  window.FIG = {
    kinds: Object.keys(KINDS),
    render(f) {
      if (!f) return '';
      if (f.svg) return f.svg;
      const fn = KINDS[f.kind];
      if (!fn) return KINDS.custom({ brief: '不明な kind: ' + f.kind });
      try { return fn(f); } catch (e) { return KINDS.custom({ brief: '描画エラー: ' + e.message }); }
    },
    // 縦型。非対応の図は null(呼び出し側で横版スケール表示に落とす)
    renderPortrait(f) {
      if (!f) return '';
      if (f.svgPortrait) return f.svgPortrait;
      if (f.svg) return null;
      const fn = PKINDS[f.kind];
      if (!fn) return null;
      try { return fn(f); } catch (e) { return null; }
    },
  };
})();
