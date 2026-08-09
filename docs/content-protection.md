# コンテンツ保護(認証付き配信)の設計と運用

作成: 2026-07-12。ロールバック基点タグ: `pre-content-protection`

## 何を解決するか

これまで `data/**`(スライド・教科書・原稿・Podcast台本)と `out/audio/**`(全音声)は
Firebase Hosting の静的ファイルとして誰でもURL直叩きで取得できた。
ログインゲート(js/auth-gate.js)はクライアントサイドのUIゲートであり、配信自体は守っていない。

この仕組みは配信そのものを認証で守る。**未ログインのHTTPリクエストにはコンテンツを返さない**。

## 仕組み(3点セット)

```
ブラウザ                Firebase Hosting              Cloud Functions v2 (asia-northeast1)
--------                ----------------              ------------------------------------
ログイン確定
  │ POST /api/session ──→ rewrite /api/** ──────────→ api関数:
  │   {idToken}                                         verifyIdToken → Firestoreロール確認
  │ ←─ Set-Cookie: __session(HttpOnly, 14日) ────────  (member/trainer/owner のみ発行)
  │
  │ GET /data/modules/A.js → rewrite /data/** ───────→ content関数:
  │   Cookie: __session                                 verifySessionCookie
  │ ←─ 200 本文(private) / 401 ───────────────────────  GCSバケットからストリーム
  │
  │ GET /out/audio/... Range: bytes=0-  ─────────────→ 同上(Range対応 → 206。iOS Safari対策)
```

- **実体の置き場**: 非公開GCSバケット `gs://<CONTENT_BUCKET>`(cutoverスクリプトが作成・同期)。
  Hostingのデプロイからは `data/**` と `out/**` を除外する(firebase.protected.json のignore)。
- **クッキー名は `__session` 固定**(HostingがFunctionsへ転送するのはこの名前のクッキーだけ)。
- **公開許可リスト**(ログインLPの実物デモが使う分だけ。functions/index.js の PUBLIC_PATHS):
  `data/registry.js`(教材名カタログ。本文なし)/ `data/modules/F.js` /
  `out/audio/F/F-1.mp3, F-2.mp3, F-5.mp3` / `out/audio/news/latest.mp3`
- **クライアント側**(js/auth-gate.js): ログイン確定後に /api/session を叩く。応答の `fresh:true`
  (=このページはクッキー無しで読み込まれた)のときだけ1回リロードして教材を取り直す。
  ゲートウェイ未稼働の環境では /api/session が404になり、何も起きない(現行本番で無害)。
- **ログアウト**(auth-gate.js / learner.js): /api/logout でクッキー破棄。未稼働なら404で無害。

## 有効化の手順(ユーザー操作が必要なのは①だけ)

1. **Blazeへアップグレード**(コンソール: https://console.firebase.google.com/project/<PROJECT_ID>/usage/details)
   - Sparkでは Cloud Functions / GCS が使えないため必須。
   - 目安コスト: 無料枠(関数200万回/月・GCS 5GB)内に収まる規模。音声は関数経由配信のため
     エグレスは従量だが、少人数利用なら月数十円〜数百円程度。
2. `bash tools/protect-cutover.sh`
   - 課金チェック → 現行ライブ版の記録 → バケット作成+同期 → functions導入 →
     firebase.json を保護版に差し替えてデプロイ、まで全自動。
3. 確認(スクリプトが最後に表示するコマンド):
   - `curl -sI https://<PROJECT_ID>.web.app/data/modules/A.js | head -1` → **401**
   - `curl -sI https://<PROJECT_ID>.web.app/data/modules/F.js | head -1` → **200**(LP公開分)
   - ブラウザでログイン → 教材・音声が見える(初回のみ自動で1回リロードが走る)

## 戻す(ロールバック)

```
bash tools/protect-rollback.sh
```
- 第一手段: 切替時に記録した旧Hostingバージョン(.protect-prev-version)をそのまま再リリース。
  **約10秒・再アップロード無し**で保護前と同じ配信に戻る。
- 旧バージョンが消えている場合は非保護設定でフル再デプロイ(数分〜十数分)。
- コードごと戻したいときは git タグ `pre-content-protection` へ。

## 切替後の運用の変更点

- **デプロイ**: `bash tools/deploy.sh` はそのまま使えるが、**教材(data/・音声)の変更は
  Hostingに載らない**。教材更新後は `gcloud storage rsync --recursive data gs://<CONTENT_BUCKET>/data`
  (音声は out/audio を同様に)が必要。protect-cutover.sh の手順2を参照。
  → deploy.sh への組み込みは切替後に実施(未切替の現在はrsyncを入れない。二重管理になるため)。
- **deploy.sh の旧バージョン削除**は保護後も問題ない(dataが載らないのでサイズは激減する)。
  ただし削除されると protect-rollback.sh の第一手段(即時復帰)が使えなくなる点だけ留意。
- **キャッシュ**: 保護コンテンツは `Cache-Control: private, max-age=3600`。CDNには載らない。
  Service Worker(sw.js)はres.okのみキャッシュするので401は残らない。
- **既知の許容リスク**:
  - ログイン済みメンバーが自分の教材をダウンロードすることは防げない(DRMなし。閲覧権限=取得権限)。
  - ログアウト後もブラウザ/SWのローカルキャッシュには閲覧済みコンテンツが残りうる(共有PCでは通常のブラウザ履歴と同等の扱い)。
  - LP公開分(上記6ファイル)は意図した公開。

## 現在(未切替)の状態

- **本番は完全に無変更**(2026-07-12時点。不在中の本番デプロイは行わない判断)。
- リポジトリには以下が入っており、次の `bash tools/deploy.sh` で一緒に本番へ載る:
  - `data/**` と `out/audio/**` への `X-Robots-Tag: noindex` ヘッダ(firebase.json。検索避けのみで挙動不変)
  - クライアントの /api/session 呼び出し(フェイルソフト。ゲートウェイ未稼働なら404で何も起きない)
- ゲートウェイのコード・設定・スクリプト一式はエミュレータでE2E検証済み(22項目全合格)。

## テスト(ローカル)

```
firebase emulators:start -c firebase.protected.json --project <PROJECT_ID> \
  --only auth,functions,firestore,hosting
node tools/protect-e2e.js   # 別ターミナル。E2E一式(401/200/206/403/クッキー発行)
```
