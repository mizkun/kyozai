/* site.config.js からの生成物のテスト
   実行: node tests/gen-config.test.js
   仕様:
   - buildManifest(site)     → PWA manifest オブジェクト(名前・色・言語が設定由来)
   - buildFunctionsEnv(site) → functions/.env の中身(OWNERS / CONTENT_BUCKET / REGION)
   - patchRules(text, owners)→ firestore.rules のオーナー判定行を設定のメールで書き換える
     マーカー行の間だけを置き換え、それ以外は1バイトも変えない(冪等)
   - 生成物と site.config.js が食い違っていないこと(実ファイル検査)
*/
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { buildManifest, buildFunctionsEnv, patchRules, MARK_BEGIN, MARK_END } = require('../tools/gen-config.js');

const site = {
  name: 'テストサイト',
  shortName: 'テスト',
  description: '説明文',
  lang: 'ja',
  brand: { accent: '#123456', bg: '#FEDCBA' },
  auth: { owners: ['a@example.com', 'b@example.com'], mode: 'domain', domains: ['example.co.jp'] },
  deploy: { contentBucket: 'my-bucket', region: 'asia-northeast1' },
};

// ---- manifest ----
const m = buildManifest(site);
assert.strictEqual(m.name, 'テストサイト');
assert.strictEqual(m.short_name, 'テスト');
assert.strictEqual(m.description, '説明文');
assert.strictEqual(m.theme_color, '#123456', 'theme_color は brand.accent 由来');
assert.strictEqual(m.background_color, '#FEDCBA', 'background_color は brand.bg 由来');
assert.strictEqual(m.lang, 'ja');
assert.strictEqual(m.start_url, '/');
assert.ok(Array.isArray(m.icons) && m.icons.length >= 2, 'アイコンを持つ');

// ---- functions/.env ----
const env = buildFunctionsEnv(site);
assert.match(env, /^OWNERS=a@example\.com,b@example\.com$/m, 'OWNERSはカンマ区切り');
assert.match(env, /^AUTH_MODE=domain$/m, 'モードをFunctionsへ渡す');
assert.match(env, /^AUTH_DOMAINS=example\.co\.jp$/m, '許可ドメインをFunctionsへ渡す');
assert.match(env, /^CONTENT_BUCKET=my-bucket$/m);
assert.match(env, /^REGION=asia-northeast1$/m);
assert.ok(!/\n\n\n/.test(env), '余分な空行を作らない');

// ---- firestore.rules のオーナー欄 ----
const rules = [
  'function isStaff() {',
  '  return request.auth != null && (',
  `    ${MARK_BEGIN}`,
  "    request.auth.token.email == 'old@example.com'",
  `    ${MARK_END}`,
  "    userRole() in ['owner', 'trainer']",
  '  );',
  '}',
].join('\n');

const patched = patchRules(rules, site.auth.owners);
assert.ok(patched.includes("request.auth.token.email == 'a@example.com'"), '1人目が入る');
assert.ok(patched.includes("request.auth.token.email == 'b@example.com'"), '2人目が入る');
assert.ok(!patched.includes('old@example.com'), '古いメールは消える');
assert.ok(patched.includes("userRole() in ['owner', 'trainer']"), 'マーカー外は保持される');
assert.match(patched, /'b@example\.com' \|\|\n\s+\/\/ <<< gen-config/, '最後の項も || で次へ繋ぐ');
assert.ok(patched.includes('function isStaff() {'), 'マーカー外は保持される(前)');

// 冪等: 2回かけても同じ
assert.strictEqual(patchRules(patched, site.auth.owners), patched, '冪等である');

// オーナー0人でも壊れない(常にfalseになる式を入れる)
const none = patchRules(rules, []);
assert.ok(!none.includes('@example.com') || none.includes('false'), 'オーナー空でも構文を保つ');
assert.ok(none.includes(MARK_BEGIN) && none.includes(MARK_END), 'マーカーは残る');

// マーカーが無いテキストはエラー(黙って何もしないと事故になる)
assert.throws(() => patchRules('no markers here', site.auth.owners), /マーカー/, 'マーカー無しはエラー');

// マーカーが複数組あるとエラー(先頭だけ置換して古い条件を残すと認可が壊れる)
const dupe = rules + '\n' + rules;
assert.throws(() => patchRules(dupe, site.auth.owners), /マーカー/, 'マーカー重複はエラー');

// rules文字列を壊す文字を含むメールは拒否する(黙って壊れたrulesを吐かない)
for (const bad of ["o'connor@example.com", 'a"b@example.com', 'x\\y@example.com', 'a\nb@example.com']) {
  assert.throws(() => patchRules(rules, [bad]), /オーナー/, `不正なメールを拒否: ${JSON.stringify(bad)}`);
}
// 正当なメールは通る
assert.doesNotThrow(() => patchRules(rules, ['a.b+c-d_e@sub.example.co.jp']), '通常のメールは通る');

// ---- firebase.json のコンテンツ経路 ----
// content.root を変えたら、Hostingのrewrite(Functionsへ転送)とignore(静的公開の除外)が
// 追従しなければならない。ここがズレると保護対象が静的配信されてゲートを迂回する
const { patchHosting } = require('../tools/gen-config.js');
const hostingSrc = JSON.stringify({
  hosting: {
    public: '.',
    rewrites: [
      { source: '/api/**', function: { functionId: 'api', region: 'asia-northeast1' } },
      { source: '/data/**', function: { functionId: 'content', region: 'asia-northeast1' } },
      { source: '/out/audio/**', function: { functionId: 'content', region: 'asia-northeast1' } },
      { source: '/lecture/**', destination: '/go.html' },
    ],
    ignore: ['firebase.json', 'data/**', 'out/**', 'tools/**'],
  },
}, null, 2) + '\n';

const hosted = JSON.parse(patchHosting(hostingSrc, { root: 'content', audioRoot: 'media/audio' }, 'asia-northeast1'));
const rw = hosted.hosting.rewrites.filter(r => r.function && r.function.functionId === 'content').map(r => r.source);
assert.deepStrictEqual(rw, ['/content/**', '/media/audio/**'], 'rewriteがcontent.rootに追従する');
assert.ok(hosted.hosting.rewrites.some(r => r.source === '/api/**'), 'api rewriteは保持');
assert.ok(hosted.hosting.rewrites.some(r => r.source === '/lecture/**'), '無関係なrewriteは保持');
assert.ok(hosted.hosting.ignore.includes('content/**'), 'ignoreにcontent配下が入る');
assert.ok(hosted.hosting.ignore.includes('media/**'), 'ignoreに音声のトップ階層が入る');
assert.ok(!hosted.hosting.ignore.includes('data/**'), '古いパスのignoreは消える');
assert.ok(hosted.hosting.ignore.includes('tools/**'), '無関係なignoreは保持');
// 冪等
assert.strictEqual(patchHosting(patchHosting(hostingSrc, { root: 'content', audioRoot: 'media/audio' }, 'asia-northeast1'),
  { root: 'content', audioRoot: 'media/audio' }, 'asia-northeast1'),
  patchHosting(hostingSrc, { root: 'content', audioRoot: 'media/audio' }, 'asia-northeast1'), 'patchHostingは冪等');

// ---- 実ファイルが site.config.js と同期しているか ----
const real = require('../site.config.js');
const realManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
assert.deepStrictEqual(
  realManifest, buildManifest(real),
  'manifest.json が site.config.js と同期している(node tools/gen-config.js を実行すること)'
);

const realRules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
assert.strictEqual(
  realRules, patchRules(realRules, real.auth.owners),
  'firestore.rules のオーナー欄が site.config.js と同期している'
);
for (const o of real.auth.owners) {
  assert.ok(realRules.includes(`'${o}'`), `rules に ${o} が入っている`);
}

console.log('gen-config: all tests passed');
