/* 研修セットspec文字列の変換 parseSpec/buildSpec のテスト
   実行: node tests/deck-spec.test.js
   仕様:
   - 従来形式 "B:1,D:2" は {unit,level} の配列に相互変換できる(後方互換)
   - デモ差し込みは "~<encodeURIComponent(文言)>" エントリ。{demo:文言} と相互変換
   - 文言に , : % & 日本語を含んでもspec文字列を壊さない(往復で一致)
   - levelは1〜3の整数のみ有効。それ以外はnull(適用側でユニット定義と突き合わせる)
*/
'use strict';
const assert = require('assert');
const { parseSpec, buildSpec } = require('../js/deck-spec.js');

// 従来形式の往復
assert.deepStrictEqual(parseSpec('B:1,D:2'), [{ unit: 'B', level: 1 }, { unit: 'D', level: 2 }]);
assert.strictEqual(buildSpec([{ unit: 'B', level: 1 }, { unit: 'D', level: 2 }]), 'B:1,D:2');

// level省略・不正値
assert.deepStrictEqual(parseSpec('B'), [{ unit: 'B', level: null }]);
assert.deepStrictEqual(parseSpec('B:9'), [{ unit: 'B', level: null }]);
assert.deepStrictEqual(parseSpec('B:x'), [{ unit: 'B', level: null }]);
assert.strictEqual(buildSpec([{ unit: 'B', level: null }]), 'B:1'); // 出力は常にlevel明示

// デモ差し込みの往復(位置も保つ)
const withDemo = [{ unit: 'B', level: 1 }, { demo: 'RAGの社内検索デモ' }, { unit: 'D', level: 1 }];
assert.deepStrictEqual(parseSpec(buildSpec(withDemo)), withDemo);
assert.ok(buildSpec(withDemo).split(',')[1].charAt(0) === '~');

// ラベル付き差し込み(~ラベル:キャプション)。既定ラベル「デモ」は出力に含めない(後方互換)
assert.strictEqual(buildSpec([{ demo: 'aa' }]), '~aa');
assert.strictEqual(buildSpec([{ demo: 'aa', label: 'デモ' }]), '~aa');
const rest = [{ demo: '15分。再開は14:00', label: '休憩' }, { unit: 'B', level: 1 }];
const restSpec = buildSpec(rest);
assert.deepStrictEqual(parseSpec(restSpec), rest);
assert.deepStrictEqual(parseSpec(buildSpec([{ demo: '', label: '質疑応答' }])), [{ demo: '', label: '質疑応答' }]);
// キャプションに「:」を含んでも壊れない(エンコード済みのため生コロンは区切りにだけ現れる)
assert.deepStrictEqual(parseSpec(buildSpec([{ demo: 'a:b', label: 'ワーク' }])), [{ demo: 'a:b', label: 'ワーク' }]);
// 旧形式(ラベル無し)はlabelキー無しで返る
assert.deepStrictEqual(parseSpec('~abc'), [{ demo: 'abc' }]);

// 扉スライド(^タイトル:リード)。リード省略可・往復一致
const gate = [{ section: 'AIの基礎', lead: 'まず言葉と仕組みから' }, { unit: 'B', level: 1 }, { section: 'エージェント' }];
assert.deepStrictEqual(parseSpec(buildSpec(gate)), gate);
assert.ok(buildSpec(gate).split(',')[0].charAt(0) === '^');
assert.deepStrictEqual(parseSpec(buildSpec([{ section: '実演: 検索/RAG, 他' }])), [{ section: '実演: 検索/RAG, 他' }]);

// レクチャー全体のタイトルページ(*タイトル:サブ)。サブ省略可・往復一致
const lect = [{ lect: 'AIと事業構想', sub: 'ミズタニキョウヘイ' }, { unit: 'B', level: 1 }];
assert.deepStrictEqual(parseSpec(buildSpec(lect)), lect);
assert.ok(buildSpec(lect).split(',')[0].charAt(0) === '*');
assert.deepStrictEqual(parseSpec(buildSpec([{ lect: 'AI研修' }])), [{ lect: 'AI研修' }]);
assert.deepStrictEqual(parseSpec(buildSpec([{ lect: '' , sub: '講師名' }])), [{ lect: '', sub: '講師名' }]);
assert.deepStrictEqual(parseSpec(buildSpec([{ lect: '実務: 検索/RAG, 他' }])), [{ lect: '実務: 検索/RAG, 他' }]);

// アジェンダページ('見出し。既定「アジェンダ」は省略形で往復)
assert.deepStrictEqual(parseSpec("'"), [{ agenda: 'アジェンダ' }]);
assert.strictEqual(buildSpec([{ agenda: 'アジェンダ' }]), "'");
const ag = [{ agenda: '本日の流れ' }, { unit: 'B', level: 1 }];
assert.deepStrictEqual(parseSpec(buildSpec(ag)), ag);
assert.ok(buildSpec(ag).split(',')[0].charAt(0) === "'");

// 表示オプション(!nocover / !nosum)。省略時=表示(後方互換)
assert.deepStrictEqual(parseSpec('!nocover,B:1,!nosum'), [{ opt: 'nocover' }, { unit: 'B', level: 1 }, { opt: 'nosum' }]);
assert.strictEqual(buildSpec([{ opt: 'nocover' }, { unit: 'B', level: 1 }]), '!nocover,B:1');

// 混在スペックの往復(ユニット・区切り・扉・オプション)
const mixed = [{ opt: 'nosum' }, { section: '第1部だけど自由題' }, { unit: 'B', level: 2 }, { demo: '15分', label: '休憩' }];
assert.deepStrictEqual(parseSpec(buildSpec(mixed)), mixed);

// 区切り文字・記号・空文字を含む文言でも壊れない
[', : % & # = ?', 'A:1,B:2', '100%引き', '', '〜デモ〜'].forEach((text) => {
  const spec = buildSpec([{ demo: text }, { unit: 'B', level: 2 }]);
  assert.strictEqual(spec.split(',').length, 2, 'カンマはエントリ区切りのみ: ' + spec);
  assert.ok(!spec.includes('&') && !spec.includes('#'), 'URLハッシュを壊す文字を含まない: ' + spec);
  assert.deepStrictEqual(parseSpec(spec), [{ demo: text }, { unit: 'B', level: 2 }]);
});

// ユニットごとの表示オーバーライド(.c0/.c1=扉 .s0/.s1=まとめ)。省略時=キー無し(全体設定に従う)
assert.deepStrictEqual(parseSpec('B:1.c0'), [{ unit: 'B', level: 1, cover: false }]);
assert.deepStrictEqual(parseSpec('B:2.s0'), [{ unit: 'B', level: 2, sum: false }]);
assert.deepStrictEqual(parseSpec('B:1.c1.s0'), [{ unit: 'B', level: 1, cover: true, sum: false }]);
assert.deepStrictEqual(parseSpec('I-LAW:1.c0'), [{ unit: 'I-LAW', level: 1, cover: false }]); // ハイフンIDと共存
assert.deepStrictEqual(parseSpec('B.c0'), [{ unit: 'B', level: null, cover: false }]); // level省略でも読める
assert.strictEqual(buildSpec([{ unit: 'B', level: 1, cover: false }]), 'B:1.c0');
assert.strictEqual(buildSpec([{ unit: 'B', level: 1, sum: true }]), 'B:1.s1');
assert.strictEqual(buildSpec([{ unit: 'B', level: 1 }]), 'B:1'); // オーバーライド無しは従来形式のまま
const ovr = [{ opt: 'nocover' }, { unit: 'B', level: 1, cover: true }, { unit: 'D', level: 2, sum: false }];
assert.deepStrictEqual(parseSpec(buildSpec(ovr)), ovr);
// 未知のサフィックスは無視(前方互換)
assert.deepStrictEqual(parseSpec('B:1.x9'), [{ unit: 'B', level: 1 }]);

// 空文字列・空エントリは無視
assert.deepStrictEqual(parseSpec(''), []);
assert.deepStrictEqual(parseSpec('B:1,,D:1'), [{ unit: 'B', level: 1 }, { unit: 'D', level: 1 }]);
assert.strictEqual(buildSpec([]), '');

// 壊れた%エンコードでも例外にしない(そのままの文字列として扱う)
assert.deepStrictEqual(parseSpec('~%E3%'), [{ demo: '%E3%' }]);

// GUID専用URLのパス解釈(/lecture|text|podcast/<guid> → 各ページのハッシュ形式)
const { parseGoPath } = require('../js/deck-spec.js');
assert.strictEqual(parseGoPath('/lecture/a1b2c3d4'), 'admin/#deck=a1b2c3d4');
assert.strictEqual(parseGoPath('/text/a1b2c3d4'), 'textbook.html#deck=a1b2c3d4');
assert.strictEqual(parseGoPath('/podcast/a1b2c3d4'), 'podcast.html#deck=a1b2c3d4');
assert.strictEqual(parseGoPath('/text/a1b2c3d4/'), 'textbook.html#deck=a1b2c3d4'); // 末尾スラッシュ許容
// 不正・対象外はnull(go.htmlはトップへ戻す)
assert.strictEqual(parseGoPath('/podcast'), null);           // プレイヤー本体(rewrite対象外だが安全側)
assert.strictEqual(parseGoPath('/text/'), null);
assert.strictEqual(parseGoPath('/text/abc/def'), null);
assert.strictEqual(parseGoPath('/text/<script>'), null);
assert.strictEqual(parseGoPath('/other/a1b2c3d4'), null);
assert.strictEqual(parseGoPath(''), null);

console.log('deck-spec: all tests passed');
