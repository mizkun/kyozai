/* 認可判定 authDecide(require, role) のテスト
   実行: node tests/auth-decide.test.js
   仕様(docs/redesign/roadmap.md 1-3):
   - require 'owner'(管理面): owner / trainer のみ許可
   - require 'member'(学習面): owner / trainer / member を許可
   - role 'pending' は常に承認待ち画面
   - role が null/undefined/未知 は拒否
*/
'use strict';
const assert = require('assert');
const decide = require('../js/auth-decide.js');

// 管理面(require: 'owner')
assert.strictEqual(decide('owner', 'owner'), 'allow');
assert.strictEqual(decide('owner', 'trainer'), 'allow');
assert.strictEqual(decide('owner', 'member'), 'deny');
assert.strictEqual(decide('owner', 'pending'), 'pending');
assert.strictEqual(decide('owner', null), 'deny');

// 学習面(require: 'member')
assert.strictEqual(decide('member', 'owner'), 'allow');
assert.strictEqual(decide('member', 'trainer'), 'allow');
assert.strictEqual(decide('member', 'member'), 'allow');
assert.strictEqual(decide('member', 'pending'), 'pending');
assert.strictEqual(decide('member', null), 'deny');
assert.strictEqual(decide('member', 'unknown-role'), 'deny');

// requireの既定は 'owner'(安全側)
assert.strictEqual(decide(undefined, 'member'), 'deny');
assert.strictEqual(decide(undefined, 'owner'), 'allow');

console.log('auth-decide: all tests passed');
