/* 配信ゲートウェイの認可判定(純関数)のテスト
   実行: node tests/authorize.test.js
   仕様: functions/authorize.js の decideAllowed(decoded, cfg, role)
   - ここがサーバ側の正。クライアント(js/auth-gate.js)はUIゲートに過ぎない
   - mode 'allowlist' … owners のメール、または role が member 以上
   - mode 'domain'    … 上記に加えて「Googleサインイン + メール検証済み + 許可ドメイン」
   - mode 'open'      … ログイン済みなら通す
*/
'use strict';
const assert = require('assert');
const { decideAllowed } = require('../functions/authorize.js');

const google = (email, verified) => ({
  uid: 'u1', email, email_verified: verified !== false,
  firebase: { sign_in_provider: 'google.com' },
});
const password = (email) => ({
  uid: 'u2', email, email_verified: true,
  firebase: { sign_in_provider: 'password' },
});
const cfg = (o) => Object.assign({ mode: 'allowlist', owners: [], domains: [] }, o);

// ---- allowlist ----
assert.strictEqual(decideAllowed(google('me@x.com'), cfg({ owners: ['me@x.com'] }), null), true, 'オーナーは通る');
assert.strictEqual(decideAllowed(google('ME@X.com'), cfg({ owners: ['me@x.com'] }), null), true, 'メールは大小無視');
assert.strictEqual(decideAllowed(google('other@x.com'), cfg({ owners: ['me@x.com'] }), null), false, '他人は通らない');
assert.strictEqual(decideAllowed(google('a@x.com'), cfg(), 'member'), true, 'member は通る');
assert.strictEqual(decideAllowed(google('a@x.com'), cfg(), 'trainer'), true, 'trainer は通る');
assert.strictEqual(decideAllowed(google('a@x.com'), cfg(), 'pending'), false, 'pending は通らない');
assert.strictEqual(decideAllowed(google('a@x.com'), cfg(), null), false, 'ロール無しは通らない');

// ---- domain ----
const dom = cfg({ mode: 'domain', domains: ['corp.co.jp'] });
assert.strictEqual(decideAllowed(google('a@corp.co.jp'), dom, null), true, '許可ドメイン+Google+検証済みは通る');
assert.strictEqual(decideAllowed(google('a@other.jp'), dom, null), false, 'ドメイン違いは通らない');
assert.strictEqual(decideAllowed(password('a@corp.co.jp'), dom, null), false,
  'パスワード登録で社用ドメインを騙っても通らない');
assert.strictEqual(decideAllowed(google('a@corp.co.jp', false), dom, null), false, '未検証メールは通らない');
assert.strictEqual(decideAllowed(google('a@sub.corp.co.jp'), dom, null), false, 'サブドメインは別物として扱う');
assert.strictEqual(decideAllowed(google('a@corp.co.jp.evil.com'), dom, null), false, '後方一致で騙されない');
assert.strictEqual(decideAllowed(google('a@corp.co.jp'), cfg({ mode: 'domain', domains: [] }), null), false,
  'domains が空なら誰も通さない(全許可にしない)');
assert.strictEqual(decideAllowed(google('a@other.jp'), dom, 'member'), true,
  'domain モードでも Firestore の role は有効');

// ---- open ----
const open = cfg({ mode: 'open' });
assert.strictEqual(decideAllowed(google('anyone@any.com'), open, null), true, 'open はログイン済みなら通る');
assert.strictEqual(decideAllowed({ uid: '', email: '' }, open, null), false, 'uid が無ければ通らない');

// ---- 異常系 ----
assert.strictEqual(decideAllowed(null, dom, null), false, 'トークン無しは通らない');
assert.strictEqual(decideAllowed({}, cfg(), null), false, '空トークンは通らない');
assert.strictEqual(decideAllowed(google('a@x.com'), cfg({ mode: 'unknown-mode' }), null), false,
  '未知のモードはフェイルクローズ');

console.log('authorize: all tests passed');
