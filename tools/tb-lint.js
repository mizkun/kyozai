#!/usr/bin/env node
/* ============================================================
   教科書の機械チェック
   使い方: node tools/tb-lint.js [ID ...](省略時はコンテンツの textbooks/ 全部)
   規約: docs/textbook-spec.md
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { ROOT, content } = require('./paths');
const sandbox = { window: { DECK: {
  registry: [], genres: [], slides: {}, scripts: {}, textbooks: {},
  defineSlides(id, s) { this.slides[id] = s; },
  defineScripts(id, m) { this.scripts[id] = m; },
  defineTextbook(id, tb) { this.textbooks[id] = tb; },
} } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(content('registry.js'), 'utf8'), sandbox);
fs.readdirSync(content('modules')).filter(f => f.endsWith('.js'))
  .forEach(f => vm.runInContext(fs.readFileSync(content('modules', f), 'utf8'), sandbox));

const args = process.argv.slice(2);
const tbDir = content('textbooks');
const files = args.length
  ? args.map(id => content('textbooks', `${id}.js`))
  : (fs.existsSync(tbDir) ? fs.readdirSync(tbDir).filter(f => f.endsWith('.js')).map(f => content('textbooks', f)) : []);
files.forEach(p => {
  if (!fs.existsSync(p)) { console.log(`ERROR: ${path.relative(ROOT, p)} が存在しない`); process.exitCode = 1; return; }
  vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox);
});

const D = sandbox.window.DECK;
const slideById = {};
Object.values(D.slides).forEach(arr => arr.forEach(sl => { slideById[sl.id] = sl; }));
const regIds = new Set(D.registry.map(r => r.id));

let errors = 0, warns = 0;
const err = (id, m) => { console.log(`  ERROR ${id}: ${m}`); errors++; };
const warn = (id, m) => { console.log(`  warn  ${id}: ${m}`); warns++; };
const len = s => [...String(s).replace(/<[^>]+>/g, '')].length;

const ALLOWED_TAGS = /^(p|b|ul|li|table|tr|th|td|pre|\/p|\/b|\/ul|\/li|\/table|\/tr|\/th|\/td|\/pre)$/;
const AIISH = [
  [/本章では|この章では/, 'テンプレ導入'],
  [/以上のように|いかがでした/, 'テンプレ結論'],
  [/極めて重要|画期的/, '大げさな意義づけ'],
  [/として機能し|を実現し/, '硬い定型表現'],
  [/専門家が指摘/, '出典なし権威づけ'],
];
const TYPES = ['fig', 'formula', 'column', 'note', 'sources'];
// KaTeX(同梱)で tex を検証
let katex = null;
try { katex = require(path.join(ROOT, 'vendor/katex/katex.min.js')); } catch (e) {}

// 本文・extras内の $...$ インライン数式をKaTeXで検証
const SPAN_RE = /\$([^$<\n]{1,300}?)\$/g;
// $…$内に裸のTeXコマンド名(バックスラッシュがJSに食われた痕跡)がないか
const BARE_TEX = /(^|[^\\a-zA-Z])(mathrm|mathbf|mathcal|times|frac|sqrt|cdot|ldots|dots|approx|partial|nabla|alpha|beta|gamma|delta|theta|lambda|sigma|mu|varepsilon|epsilon|omega|infty|leq|geq|neq|propto|langle|rangle|hat|tilde|text|operatorname)(?![a-zA-Z])/;
function checkInline(tag, text) {
  if (!katex || text == null) return;
  let m; SPAN_RE.lastIndex = 0;
  const s = String(text);
  while ((m = SPAN_RE.exec(s)) !== null) {
    try { katex.renderToString(m[1], { throwOnError: true }); }
    catch (ex) { err(tag, `インライン数式が不正: $${m[1].slice(0, 40)}$ — ${String(ex.message).slice(0, 60)}(JS文字列内は \\\\ エスケープ)`); }
    if (/\t/.test(m[1]) || BARE_TEX.test(m[1])) {
      err(tag, `インライン数式にバックスラッシュ欠落の疑い: $${m[1].slice(0, 40)}$(JS文字列では \\\\ と書く)`);
    }
  }
}

const targets = args.length ? args : Object.keys(D.textbooks);
for (const id of targets) {
  const tb = D.textbooks[id];
  console.log(`\n=== ${id}`);
  if (!tb) { err(id, 'defineTextbook が無い'); continue; }
  if (!regIds.has(id)) err(id, 'レジストリに無いID');
  const secs = tb.sections || [];
  if (secs.length < 3 || secs.length > 8) warn(id, `節数 ${secs.length}(目安3〜7)`);
  const totals = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  secs.forEach((sec, si) => {
    const tag = `${id} 節${si + 1}`;
    if (!sec.h) err(tag, '見出しが無い');
    if (/^(はじめに|まとめ|おわりに)$/.test(sec.h || '')) warn(tag, `見出し「${sec.h}」は禁止(具体的な言葉で)`);
    for (let l = 1; l <= 5; l++) {
      const body = sec.body && sec.body[l];
      if (!body) { err(tag, `L${l} の本文が無い`); continue; }
      const n = len(body);
      totals[l] += n;
      if (n < 200) warn(`${tag}:L${l}`, `短い(${n}字・下限のみ目安。上限なし=深く書く)`);
      // $...$ 内の < は数式(y_{<t}等)なのでタグ検査から除外
      (body.replace(/\$[^$]*\$/g, '').match(/<\/?([a-zA-Z0-9]+)/g) || []).forEach(t => {
        if (!ALLOWED_TAGS.test(t.replace('<', ''))) err(`${tag}:L${l}`, `許可外タグ ${t}>`);
      });
      AIISH.forEach(([re, label]) => { if (re.test(body)) warn(`${tag}:L${l}`, `AIくさい表現(${label})`); });
      // 学習者に見える本文に制作メモ・運用注記を残さない
      ['要更新', '講義前', 'プレースホルダ', '※サンプル', 'TODO'].forEach(w => {
        if (body.includes(w)) err(`${tag}:L${l}`, `本文に制作メモの残骸「${w}」`);
      });
      checkInline(`${tag}:L${l}`, body);
      if (/モジュール/.test(body)) err(`${tag}:L${l}`, '禁止語「モジュール」');
      if (/スライド/.test(body)) warn(`${tag}:L${l}`, '「スライド」への言及(教科書単体で完結させる)');
    }
    (sec.extras || []).forEach((e, ei) => {
      const etag = `${tag} extra${ei + 1}`;
      checkInline(etag, e.html); checkInline(etag, e.note); checkInline(etag, e.title);
      if (!(e.score >= 1 && e.score <= 100)) err(etag, `score が不正: ${e.score}`);
      if (!TYPES.includes(e.type)) err(etag, `type が不正: ${e.type}`);
      if (e.type === 'fig' && e.slide) {
        const sl = slideById[e.slide];
        if (!sl) err(etag, `参照スライドが無い: ${e.slide}`);
        else {
          const isLvl = v => v && typeof v === 'object' && !Array.isArray(v) &&
            Object.keys(v).every(k => ['1', '2', '3'].includes(k));
          const bodies = isLvl(sl.body) ? Object.values(sl.body) : [sl.body];
          // figure/cards/table/plist/steps はリーダーが埋め込み描画できる。panel/html は不可
          if (!bodies.some(b => b && (b.figure || b.cards || b.table || b.plist || b.steps)))
            err(etag, `参照スライド ${e.slide} は埋め込めるbodyを持たない(panel/htmlはfig参照不可)`);
        }
      }
      if (e.type === 'fig' && !e.slide && !e.html) err(etag, 'fig に slide も html も無い');
      if (e.type === 'formula') {
        if (!e.tex && !e.html) err(etag, 'formula に式が無い');
        if (!e.tex) warn(etag, '数式がLaTeX化されていない(tex フィールドを追加)');
        if (e.tex && katex) {
          try { katex.renderToString(e.tex, { displayMode: true, throwOnError: true }); }
          catch (ex) { err(etag, `LaTeXが不正: ${String(ex.message).slice(0, 80)}`); }
        }
      }
      if (e.type === 'sources') {
        if (!Array.isArray(e.items) || !e.items.length) err(etag, 'sources に items が無い');
        (e.items || []).forEach((it, ii) => {
          if (!it.label) err(etag, `items[${ii}] に label が無い`);
          if (!/^https?:\/\/\S+$/.test(it.url || '')) err(etag, `items[${ii}] の url が不正: ${it.url}`);
        });
      }
    });
  });
  console.log(`  節${secs.length} / 本文字数 L1:${totals[1]} L2:${totals[2]} L3:${totals[3]} L4:${totals[4]} L5:${totals[5]}`);
}
console.log(`\n---- 結果: ${errors} errors / ${warns} warnings ----`);
process.exit(errors ? 1 : 0);
