# セットアップ

必要なのは Node.js 20+ と、静的ファイルを配れる何かだけです。
以下は上から順に「無くても動く」ものが並んでいます。必要になったところまでやってください。

## 1. とりあえず動かす

```bash
git clone https://github.com/mizkun/kyozai.git my-site && cd my-site
python3 -m http.server 8080
```

`http://localhost:8080` にサンプル教材3本が出ます。ログインもデータベースも要りません。
進捗としおりはブラウザの localStorage に残ります。

## 2. 自分のサイトにする

`site.config.js` を編集します。最低限ここだけ:

```js
name: 'あなたのサイト名',
description: '何を教えるサイトか1行で',
brand: { accent: '#047857', ... },   // 主色。他のトークンも合わせて変える
```

色は `brand.accent` を変えれば UI 全体が追従します(CSS変数に流し込む作り)。
書体を変えるときは各HTMLの Google Fonts の `<link>` と `css/*.css` の `--font` を直します。

反映:

```bash
node tools/gen-config.js        # manifest.json 等を設定から作り直す
bash tools/health-check.sh      # 全項目が通ることを確認
```

## 3. 教材を作る

`content/` の3本はサンプルです。形式は `docs/slide-spec.md`(スライド)、
`docs/textbook-spec.md`(教科書)、`docs/narration-spec.md`(音声原稿)、
`docs/podcast-spec.md`(Podcast台本)にあります。

足場を作る:

```bash
node tools/new-unit.js MYUNIT --genre "ジャンル名" --name "教材名" --lead "1行紹介"
```

Claude Code を使うなら `skills/` の制作スキルが全工程を持っています。
`lecture-library` はテーマから構成定義・量産・検収まで、`talk-to-slides` は口頭メモから
1本作るところまでを手順化しています。

書いたら必ず lint を通します:

```bash
node tools/lint.js          # スライド(文字あふれ・図・出典・制作メモの混入)
node tools/tb-lint.js       # 教科書(レベル間の整合・数式)
node tools/script-lint.js   # ナレーション原稿(TTSで読めない記号)
node tools/podcast-lint.js  # Podcast台本
```

## 4. 教材を保つ

古くなる教材を放置しないための仕組みです。

```bash
node tools/freshness.js            # asOf から経過月数を出す。時事語のasOf漏れも検出
node tools/maintenance.js --due    # 更新間隔を超えたユニット(発注リストの正)
node tools/maintenance.js --touch A,B --changed A   # 監修したら記録する
```

`content/maintenance.json` にユニットごとの更新間隔を持たせます。既定は
`site.config.js` の `authoring.cadence`(高30日 / 中90日 / 低180日)。

**`asOf` の考え方**: これは「情報の時点」であって「最後に見た日」ではありません。
確認して内容が変わっていなければ**据え置きが正解**です。毎回今日の日付に書き換えるのは
出典の時点を偽ることになります。`tools/maintenance.js --touch` が「監修した事実」を
`lastAudited` に、「本文を変えた事実」を `lastChanged` に分けて記録するのはこのためです。

公開されていない資料(仕様書・議事録・Wiki・コードベース)を情報源にする場合は
`site.config.js` の `authoring` を設定します。
`verify.mode: 'internal'` にすると、渡した情報源が正になり、外部での裏取りを求めません。

## 5. 音声をつける(任意)

ElevenLabs を使います。`.env` に API キーを置いてください(gitignore 済み)。

```bash
bash tools/setup-elevenlabs.sh   # 対話でキーと声を設定
node tools/tts.js MYUNIT         # ナレーション音声
node tools/tts-podcast.js MYUNIT # Podcast音声
```

音声は `out/audio/` に出ます。容量が大きいので git には入れません。
音声が無くても全ページ正常に動きます(再生ボタンが出ないだけ)。

## 6. Firebase Hosting に載せる(任意)

静的ファイルなので、置ければどこでも動きます。Firebase を使う場合:

```bash
firebase init hosting     # 既存の firebase.json を活かすなら不要
bash tools/deploy.sh      # 索引再生成 → デプロイ → 旧バージョン削除
```

`site.config.js` の `deploy.firebaseProject` を設定しておくこと。

## 7. ログインで保護する(任意)

`site.config.js` の `auth` を変えます。

**個別に許可する(招待制)**

```js
auth: {
  provider: 'firebase',
  mode: 'allowlist',
  owners: ['you@example.com'],
  firebase: { apiKey: '...', authDomain: '...', projectId: '...' },
}
```

Firestore の `users/{uid}.role` で `owner` / `trainer` / `member` / `pending` を管理します。
初回ログインは `pending` で登録され、閲覧できません。ロールの付与はコンソールか Admin SDK から。
`node tools/gen-config.js` が `firestore.rules` のオーナー欄を設定から書き換えます。

**組織のドメインで許可する**

```js
auth: { provider: 'firebase', mode: 'domain', domains: ['example.co.jp'], ... }
```

許可したドメインのアカウントなら、承認待ちを踏まずに `member` として入れます。

判定はサーバ(`functions/authorize.js`)が行い、次の3つをすべて満たす場合のみ通します。
メールアドレスの文字列だけでは所属の根拠にならないためです。

1. Googleでサインインしている（パスワード登録で他組織のドメインを名乗れないように）
2. メールが検証済み
3. ドメインが `domains` と完全一致（サブドメインや後方一致は通しません）

`domains` が空のときは誰も通しません。判定の全ケースは `tests/authorize.test.js` にあります。

**配信そのものを守る**

上記はクライアント側のゲートで、UIは守れますが静的ファイルへの直アクセスは防げません。
配信自体を認証で守る仕組みは `docs/content-protection.md` にあります
(Cloud Functions + 非公開GCS。Blazeプランが必要)。
