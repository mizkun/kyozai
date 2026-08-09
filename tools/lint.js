#!/usr/bin/env node
/* ============================================================
   スライド正本の機械チェック
   使い方: node tools/lint.js [ID ...]   (省略時はコンテンツの modules/ 全部)
   規約: docs/slide-spec.md
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { ROOT, content } = require('./paths');
const KINDS = ['compare', 'flow', 'arrowsteps', 'bars', 'matrix', 'layers', 'timeline', 'cycle', 'axis', 'venn', 'funnel', 'curve', 'graph', 'custom'];
const BODY_TYPES = ['cards', 'table', 'steps', 'plist', 'panel', 'figure', 'html'];
const LIMITS = { title: 24, msg: 48, point: 45 };
const BANNED = ['モジュール'];
let katex = null;
try { katex = require(path.join(ROOT, 'vendor/katex/katex.min.js')); } catch (e) {}

// registry + modules を読み込む
const sandbox = { window: { DECK: { registry: [], genres: [], slides: {}, defineSlides(id, s) { this.slides[id] = s; } } } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);

const args = process.argv.slice(2);
const files = args.length
  ? args.map(id => content('modules', `${id}.js`))
  : fs.readdirSync(content('modules')).filter(f => f.endsWith('.js')).map(f => content('modules', f));
files.forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), sandbox));

const D = sandbox.window.DECK;
const regById = {};
D.registry.forEach(r => { regById[r.id] = r; });

// $…$内に裸のTeXコマンド名(バックスラッシュがJSに食われた痕跡)がないか
const BARE_TEX = /(^|[^\\a-zA-Z])(mathrm|mathbf|mathcal|times|frac|sqrt|cdot|ldots|dots|approx|partial|nabla|alpha|beta|gamma|delta|theta|lambda|sigma|mu|varepsilon|epsilon|omega|infty|leq|geq|neq|propto|langle|rangle|hat|tilde|text|operatorname)(?![a-zA-Z])/;

// ---- 図のジオメトリ検査(テキストのはみ出し・重なりを座標で機械検出) ----
let FIG = null;
try {
  const figSandbox = { window: {} };
  vm.createContext(figSandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/figures.js'), 'utf8'), figSandbox);
  FIG = figSandbox.window.FIG;
} catch (e) {}

function rectBoxes(svg) {
  // raw SVG内の<rect>(角丸ブロック)を収集 — 文字の「枠はみ出し」検査に使う
  const rects = [];
  String(svg).replace(/<rect\b[^>]*>/g, tk => {
    const at = {};
    tk.replace(/([a-zA-Z-]+)="([^"]*)"/g, (_, k, v) => { at[k] = v; return ''; });
    const w = +at.width || 0, h = +at.height || 0;
    if (w > 40 && h > 24) rects.push({ x0: +at.x || 0, y0: +at.y || 0, x1: (+at.x || 0) + w, y1: (+at.y || 0) + h, area: w * h });
    return '';
  });
  return rects;
}

function textBoxes(svg) {
  const vb = String(svg).match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const W = vb ? +vb[1] : 1140;
  const boxes = [];
  const tokens = String(svg).split(/(<[^>]+>)/);
  const gStack = [];
  let cur = null;
  for (const tk of tokens) {
    if (tk.startsWith('<g')) { const m = tk.match(/data-minlv="(\d)"/); gStack.push(m ? +m[1] : null); }
    else if (tk.startsWith('</g')) gStack.pop();
    else if (tk.startsWith('<text')) {
      const at = {};
      tk.replace(/([a-zA-Z-]+)="([^"]*)"/g, (_, k, v) => { at[k] = v; return ''; });
      cur = {
        x: +at.x || 0, y: +at.y || 0, size: +(at['font-size'] || 19),
        anchor: at['text-anchor'] || 'start',
        minlv: at['data-minlv'] ? +at['data-minlv'] : (gStack.filter(Boolean).slice(-1)[0] || 1),
        text: '',
      };
    } else if (tk.startsWith('</text')) {
      if (cur && cur.text.trim()) {
        // 全角≈1em・半角≈0.56emでテキスト幅を概算
        const wch = [...cur.text.trim()].reduce((a, c) => a + (c.charCodeAt(0) > 0x2E80 ? 1 : 0.56), 0);
        const w = wch * cur.size;
        cur.x0 = cur.anchor === 'middle' ? cur.x - w / 2 : cur.anchor === 'end' ? cur.x - w : cur.x;
        cur.x1 = cur.x0 + w;
        cur.y0 = cur.y - cur.size * 0.85;
        cur.y1 = cur.y + cur.size * 0.2;
        boxes.push(cur);
      }
      cur = null;
    } else if (cur && !tk.startsWith('<')) cur.text += tk;
  }
  return { boxes, W };
}

function checkFigureGeometry(id, fig, levels) {
  let svg = fig.svg;
  if (!svg && FIG && fig.kind && fig.kind !== 'custom') {
    try { svg = FIG.render(fig); } catch (e) { err(id, `図の描画に失敗: ${e.message}`); return; }
  }
  if (!svg) return;
  const { boxes, W } = textBoxes(svg);
  for (const b of boxes) {
    if (b.x0 < -2 || b.x1 > W + 2) {
      err(id, `図のテキストが横にはみ出し: 「${b.text.trim().slice(0, 18)}」(x ${Math.round(b.x0)}〜${Math.round(b.x1)} / 幅${W})`);
    }
  }
  // 文字がアンカー位置の属する最小のrect(枠)から横にはみ出していないか(B-3型の壊れの検出)
  const rects = rectBoxes(svg);
  for (const b of boxes) {
    const holders = rects.filter(r => b.x >= r.x0 && b.x <= r.x1 && b.y >= r.y0 && b.y <= r.y1);
    if (!holders.length) continue;
    const r = holders.sort((a, c) => a.area - c.area)[0];
    if (b.x0 < r.x0 - 6 || b.x1 > r.x1 + 6) {
      err(id, `図のテキストが枠からはみ出し: 「${b.text.trim().slice(0, 18)}」(文字x ${Math.round(b.x0)}〜${Math.round(b.x1)} / 枠x ${Math.round(r.x0)}〜${Math.round(r.x1)})`);
    }
  }
  for (const lv of levels) {
    const vis = boxes.filter(b => (b.minlv || 1) <= lv);
    for (let i = 0; i < vis.length; i++) {
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], c = vis[j];
        const ox = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0);
        const oy = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0);
        if (ox > 10 && oy > 7) {
          err(id, `図のテキスト同士が重なる(L${lv}): 「${a.text.trim().slice(0, 14)}」×「${c.text.trim().slice(0, 14)}」`);
          return; // 1図につき1件報告(修正後に再検出)
        }
      }
    }
  }
}

let errors = 0, warns = 0;
const err = (id, msg) => { console.log(`  ERROR ${id}: ${msg}`); errors++; };
const warn = (id, msg) => { console.log(`  warn  ${id}: ${msg}`); warns++; };

const isLvlObj = v => v && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length > 0 && Object.keys(v).every(k => ['1', '2', '3'].includes(k));
const variants = v => v == null ? [] : (isLvlObj(v) ? Object.values(v) : [v]);
const len = s => [...String(s)].length;

// 投影されるテキストを再帰収集(note は除外)
function projectedTexts(body) {
  const out = [];
  (function rec(v) {
    if (v == null) return;
    if (typeof v === 'string') { out.push(v); return; }
    if (Array.isArray(v)) { v.forEach(rec); return; }
    if (typeof v === 'object') Object.entries(v).forEach(([k, vv]) => { if (k !== 'svg') rec(vv); });
  })(body);
  return out;
}

for (const [mid, slides] of Object.entries(D.slides)) {
  const reg = regById[mid];
  console.log(`\n=== ${mid} ${reg ? reg.name : '(レジストリ未登録!)'} — ${slides.length}枚(表紙除く)`);
  if (!reg) err(mid, `${path.relative(ROOT, content('registry.js'))} に未登録`);
  const levels = (reg && reg.levels) || [1];
  const seen = new Set();
  let customCount = 0;

  slides.forEach(sl => {
    const id = sl.id || '(id無し)';
    if (seen.has(id)) err(id, 'id重複'); seen.add(id);
    if (!sl.id || !sl.title || !sl.msg || !sl.body || !sl.point) err(id, 'title/msg/body/point のいずれかが欠落');
    if (sl.minLevel && !levels.includes(sl.minLevel)) warn(id, `minLevel:${sl.minLevel} だがレジストリ levels は [${levels}]`);

    // 字数と文末
    for (const [field, lim] of Object.entries(LIMITS)) {
      variants(sl[field]).forEach(v => {
        if (len(v) > lim) err(id, `${field} が${len(v)}字(上限${lim}): 「${v}」`);
        if (/。$/.test(v)) err(id, `${field} が「。」で終わる: 「${v}」`);
      });
    }
    // 出典行の長さ(多すぎるとキーメッセージに接近する — 実行時に自動縮小されるが、2行相当なら警告)
    if (sl.sources && sl.sources.length) {
      const w = sl.sources.reduce((a, s2) => a + [...String(s2.label)].reduce((x, c) => x + (c.charCodeAt(0) > 0x2E80 ? 7.4 : 4.4), 0) + 30, 40);
      const avail = 1140 - 128 - (sl.asOf ? 130 : 0);
      if (w > avail * 1.55) warn(id, `出典行が長い(推定${Math.round(w)}px/幅${avail}px) — ラベル短縮を推奨`);
    }
    // 禁止語(投影面)
    const texts = [...variants(sl.title), ...variants(sl.msg), ...variants(sl.point),
      ...variants(sl.body).flatMap(projectedTexts)];
    BANNED.forEach(w => texts.forEach(t => { if (String(t).includes(w)) err(id, `投影文言に禁止語「${w}」: 「${String(t).slice(0, 40)}」`); }));
    // 投影面に運用注記・制作メモを書かない(出典は sources リンク、更新指示は note へ)
    ['要更新', '講義前', '※サンプル', 'プレースホルダ', 'TODO'].forEach(w => texts.forEach(t => {
      if (String(t).includes(w)) err(id, `投影文言に運用注記「${w}」(sourcesリンクとnoteへ移す): 「${String(t).slice(0, 40)}」`);
    }));
    // sources(一次情報リンク)の検証
    if (sl.sources) {
      if (!Array.isArray(sl.sources)) err(id, 'sources は配列で書く');
      else sl.sources.forEach((s2, i2) => {
        if (!s2.label) err(id, `sources[${i2}] に label が無い`);
        if (!/^https?:\/\/\S+$/.test(s2.url || '')) err(id, `sources[${i2}] の url が不正: ${s2.url}`);
      });
    }
    // $...$ インライン数式をKaTeXで検証(note含む)
    if (katex) {
      const SPAN_RE = /\$([^$<\n]{1,300}?)\$/g;
      [...texts, ...variants(sl.note)].forEach(t => {
        let m; SPAN_RE.lastIndex = 0;
        const str = String(t);
        while ((m = SPAN_RE.exec(str)) !== null) {
          try { katex.renderToString(m[1], { throwOnError: true }); }
          catch (ex) { err(id, `インライン数式が不正: $${m[1].slice(0, 40)}$ — ${String(ex.message).slice(0, 60)}`); }
          // バックスラッシュ欠落の疑い(\times→タブ等、JSに食われてKaTeX構文は通るが表示が壊れる)
          if (/\t/.test(m[1]) || BARE_TEX.test(m[1])) {
            err(id, `インライン数式にバックスラッシュ欠落の疑い: $${m[1].slice(0, 40)}$(JS文字列では \\\\ と書く)`);
          }
        }
      });
    }

    // body 構造
    variants(sl.body).forEach(b => {
      if (!b || typeof b !== 'object') { err(id, 'body が不正'); return; }
      const keys = Object.keys(b).filter(k => BODY_TYPES.includes(k));
      if (keys.length !== 1) err(id, `body は1コンポーネント(検出: ${keys.join(',') || '無し'})`);
      const t = keys[0];
      if (t === 'cards' && (b.cards.length < 2 || b.cards.length > 3)) warn(id, `cards は2〜3枚(現在${b.cards.length})`);
      if (t === 'table' && b.table.rows.length > 6) err(id, `表は6行まで(現在${b.table.rows.length})`);
      if (t === 'steps') {
        if (b.steps.length > 4) err(id, `steps は4個まで(現在${b.steps.length})`);
        if (b.timer && !/^(O|P)/.test(mid)) warn(id, 'timer はデモ・ハンズオン系のみ');
      }
      if (t === 'plist' && (b.plist.length < 3 || b.plist.length > 5)) warn(id, `plist は3〜5個(現在${b.plist.length})`);
      if (t === 'figure') {
        const f = b.figure;
        if (!f.svg && !KINDS.includes(f.kind)) err(id, `不明な figure.kind: ${f.kind}`);
        checkFigureGeometry(id, f, levels);
        if (f.kind === 'custom') { customCount++; if (!f.brief) err(id, 'custom に brief が無い'); }
        if (f.caption) warn(id, 'キャプションは廃止(図の結論は point へ)');
        if (f.svg && /#(7724EB|0F766E)/i.test(f.svg)) err(id, 'SVG内に生のアクセント色コード(var(--accent)/var(--accent2)を使う)');
        if (f.svg) {
          const m = f.svg.match(/font-size="(\d+(?:\.\d+)?)"/g) || [];
          m.forEach(fs2 => { const n = parseFloat(fs2.match(/[\d.]+/)[0]); if (n < 19) err(id, `SVG内フォント${n}px(最小19px)`); });
        }
      }
      if (t === 'panel') {
        const p = b.panel;
        // 数式らしい記号を含む場合のみLaTeX化を要求(問いかけ用の文章panelは対象外)
        if (p.formula && !p.tex && /[=≈∑∂×√≤≥∈‖^]|\d\s*[+\-*/]\s*\d/.test(p.formula)) warn(id, '数式がLaTeX化されていない(panel に tex を追加)');
        if (p.tex && katex) {
          try { katex.renderToString(p.tex, { displayMode: true, throwOnError: true }); }
          catch (ex) { err(id, `LaTeXが不正: ${String(ex.message).slice(0, 80)}`); }
        }
      }
      if (t === 'html') {
        // 記事表示(@shared参照・article-box)はE4/AF/Qの設計上の正当用途なので警告しない
        const h = String(b.html || '');
        const isArticle = h.startsWith('@shared:') || h.includes('article-box');
        if (!isArticle) warn(id, 'html は逃げ道(乱用しない)');
      }
    });
  });
  if (customCount > 1) err(mid, `custom は1ユニット1枚まで(現在${customCount})`);

  // 枚数規定(表紙込み・L1表示)
  const l1Count = 1 + slides.filter(sl => (sl.minLevel || 1) <= 1).length;
  const isDemo = /^O\d/.test(mid), isWork = /^P\d/.test(mid), isIndustry = /^I-/.test(mid);
  // C2=旧レベル出し分け統合で11枚(歴史の因果を削らない判断)、M=使い方+設計思想の2階層構成で11枚
  const exempt = ['AH', 'C2', 'M', 'CE', 'HE', 'LE'].includes(mid);
  if (isDemo && (l1Count < 2 || l1Count > 4)) warn(mid, `デモは表紙込み2〜4枚目安(現在${l1Count})`);
  else if (isWork && (l1Count < 3 || l1Count > 6)) warn(mid, `ハンズオンは表紙込み3〜6枚目安(現在${l1Count})`);
  else if (isIndustry && (l1Count < 4 || l1Count > 7)) warn(mid, `業界事例は表紙込み4〜7枚目安(現在${l1Count})`);
  else if (!isDemo && !isWork && !isIndustry && !exempt && (l1Count < 5 || l1Count > 10))
    warn(mid, `本編は表紙込み6〜9枚目安(現在${l1Count})`);
  console.log(`  L1表示: 表紙込み${l1Count}枚 / custom待ち${customCount}件`);
}

console.log(`\n---- 結果: ${errors} errors / ${warns} warnings ----`);
process.exit(errors ? 1 : 0);
