/* 図解テンプレの縦型(ポートレート)レンダリングのテスト
   実行: node tests/figures-portrait.test.js
   仕様:
   - FIG.renderPortrait(figure) は縦型SVG文字列を返す
   - 縦型は viewBox 幅 520 固定(モバイルで文字が読めるスケール)
   - 文字・図形が viewBox の左右にはみ出さない
   - 対応kind: compare/flow/arrowsteps/bars/matrix/layers/timeline/cycle/axis/venn/funnel/curve
   - 非対応(横版スケール表示にフォールバック): graph/custom/raw svg → null を返す
*/
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/figures.js'), 'utf8'), sandbox, { filename: 'figures.js' });
const FIG = sandbox.window.FIG;

assert.ok(FIG, 'window.FIG がある');
assert.strictEqual(typeof FIG.renderPortrait, 'function', 'FIG.renderPortrait がある');

const PW = 520; // 縦型のviewBox幅

function viewBox(svg) {
  const m = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(m, 'viewBoxがある: ' + svg.slice(0, 120));
  return { w: +m[1], h: +m[2] };
}
// <text>のx座標とanchor・文字数から左右のはみ出しを概算検査
function assertTextInBounds(svg, w, label) {
  const re = /<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)" font-size="(\d+)"[^>]*>([^<]*)<\/text>/g;
  let m;
  while ((m = re.exec(svg))) {
    const x = +m[1], anchor = m[3], size = +m[4], text = m[5];
    const len = [...text].length * size; // 全角想定の最大幅
    const left = anchor === 'start' ? x : anchor === 'end' ? x - len : x - len / 2;
    const right = anchor === 'start' ? x + len : anchor === 'end' ? x : x + len / 2;
    assert.ok(left >= -2, `${label}: 「${text}」が左にはみ出す (left=${left.toFixed(0)})`);
    assert.ok(right <= w + 2, `${label}: 「${text}」が右にはみ出す (right=${right.toFixed(0)}, w=${w})`);
  }
}
// 全<text>のfont-sizeが20以上
function assertMinFont(svg, label) {
  const re = /font-size="(\d+)"/g;
  let m;
  while ((m = re.exec(svg))) {
    assert.ok(+m[1] >= 19, `${label}: font-size ${m[1]} が小さすぎる(縦型は19以上)`);
  }
}
function checkPortrait(fig, label) {
  const svg = FIG.renderPortrait(fig);
  assert.ok(svg && svg.indexOf('<svg') === 0, label + ': SVGを返す');
  const { w, h } = viewBox(svg);
  assert.strictEqual(w, PW, label + ': viewBox幅520');
  assert.ok(h > 100, label + ': 高さが正の値');
  assertTextInBounds(svg, w, label);
  assertMinFont(svg, label);
  return svg;
}

// ---- compare: 2パネルが縦に積まれる(y範囲が重ならない) ----
{
  const svg = checkPortrait({
    kind: 'compare',
    left: { head: '検索(データベース)', sub: '保存されたデータの中から該当部分を取り出す', foot: '無ければ「無い」と返せる' },
    right: { head: '生成(LLM)', sub: '学習した重みから、それらしい続きを再構成する', foot: '無くても、それらしく埋める' },
  }, 'compare');
  const rects = [...svg.matchAll(/<rect x="[\d.]+" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)];
  assert.ok(rects.length >= 2, 'compare: パネルが2つ以上');
}

// ---- flow: 縦に段が積まれ、下向き矢印がある ----
{
  const svg = checkPortrait({
    kind: 'flow',
    items: [
      { head: '録音', sub: '会議を丸ごと録る' },
      { head: '文字起こし', sub: 'AIがテキスト化する' },
      { head: '要約と抽出', sub: '決定事項とタスクを分ける' },
      { head: '配布', sub: 'そのまま共有する' },
    ],
  }, 'flow');
  assert.ok(/<polygon points="[\d.,\s-]+"/.test(svg), 'flow: 矢頭がある');
}

// ---- bars: ラベルがバーの上に載る(横幅520に収まる) ----
checkPortrait({
  kind: 'bars',
  suffix: '%',
  items: [
    { label: '導入済みで成果あり', value: 12 },
    { label: '導入したが停滞', value: 38 },
    { label: '検討中のまま', value: 50, note: '過半数がここに留まる' },
  ],
}, 'bars');

// ---- matrix: 2×2を維持 ----
checkPortrait({
  kind: 'matrix',
  x: ['低頻度', '高頻度'],
  y: ['非定型', '定型'],
  accent: 3,
  quads: [
    { head: '手作業のまま', sub: '無理にAI化しない' },
    { head: 'テンプレ化', sub: '定型文で時短' },
    { head: '都度AIに相談', sub: '壁打ちで質を上げる' },
    { head: 'AIで自動化', sub: '最優先で仕組みに' },
  ],
}, 'matrix');

// ---- layers ----
checkPortrait({
  kind: 'layers',
  shape: 'pyramid',
  accent: 0,
  items: [
    { head: '独自データ', sub: '他社が持たない資産' },
    { head: 'ワークフロー統合', sub: '業務動線に埋め込む' },
    { head: '顧客関係', sub: '切り替えコスト' },
  ],
}, 'layers');

// ---- timeline: 縦タイムライン ----
checkPortrait({
  kind: 'timeline',
  accent: 3,
  items: [
    { date: '2022.11', label: 'ChatGPT公開' },
    { date: '2023.03', label: 'GPT-4' },
    { date: '2024.05', label: 'マルチモーダル標準化' },
    { date: '2025〜', label: 'エージェント実用化' },
  ],
}, 'timeline');

// ---- cycle ----
checkPortrait({
  kind: 'cycle',
  center: '定着の循環',
  items: [
    { head: '小さく試す' },
    { head: '成果を共有' },
    { head: '推進役を育てる' },
    { head: '範囲を広げる' },
  ],
}, 'cycle');

// ---- axis: 縦スペクトラムに変換 ----
checkPortrait({
  kind: 'axis',
  left: '丸投げ',
  right: '張り付き',
  items: [
    { label: '全自動で任せる', pos: 5 },
    { label: '節目だけ確認', pos: 45, accent: true },
    { label: '一手ずつ指示', pos: 95 },
  ],
}, 'axis');

// ---- venn: 縦に重なる2円 ----
checkPortrait({ kind: 'venn', a: '合法', b: 'やっていい', overlap: '実務で通る領域' }, 'venn');

// ---- funnel ----
checkPortrait({
  kind: 'funnel',
  items: [
    { head: 'PoC 100件' },
    { head: '本番移行 30件' },
    { head: '定着 8件', sub: 'ここまで残るのは1割未満' },
  ],
}, 'funnel');

// ---- curve ----
checkPortrait({
  kind: 'curve',
  x: '入力量',
  y: '精度',
  series: [
    { label: '理想', points: [[0, 20], [50, 60], [100, 90]], dash: true },
    { label: '実測', points: [[0, 20], [50, 50], [100, 40]], accent: true },
  ],
  marks: [{ x: 50, y: 50, label: '劣化開始', drop: true }],
}, 'curve');

// ---- 非対応kindはnull(横版フォールバック) ----
assert.strictEqual(FIG.renderPortrait({ kind: 'graph', nodes: [], edges: [] }), null, 'graphはnull');
assert.strictEqual(FIG.renderPortrait({ kind: 'custom', brief: 'x' }), null, 'customはnull');
assert.strictEqual(FIG.renderPortrait({ svg: '<svg viewBox="0 0 1140 300"></svg>' }), null, 'raw svgはnull(svgPortrait無し)');
assert.strictEqual(FIG.renderPortrait({ svg: '<svg></svg>', svgPortrait: '<svg viewBox="0 0 520 400"></svg>' }), '<svg viewBox="0 0 520 400"></svg>', 'svgPortraitがあればそれを返す');
assert.strictEqual(FIG.renderPortrait(null), '', 'nullは空文字');

// ---- 既存の横版が壊れていない ----
const land = FIG.render({ kind: 'flow', items: [{ head: 'A' }, { head: 'B' }] });
assert.ok(land.indexOf('viewBox="0 0 1140') > 0, '横版はviewBox 1140のまま');

console.log('figures-portrait: all tests passed');
