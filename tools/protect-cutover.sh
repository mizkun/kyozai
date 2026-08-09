#!/bin/bash
# ============================================================
# コンテンツ保護への切替(カットオーバー)
# 使い方: bash tools/protect-cutover.sh
# 前提: Blazeプラン(課金有効)。無効なら何もせず終了する。
# やること:
#   1. 現在のHostingライブ版のバージョン名を記録(即時ロールバック用)
#   2. GCSバケット(非公開)を用意し data/ と out/audio/ を同期
#   3. functions の依存を導入し、firebase.json を保護版に差し替えてデプロイ
# 復旧: bash tools/protect-rollback.sh(所要1分・再アップロード不要)
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

source tools/site-config.sh
node tools/gen-config.js   # functions/.env と rules を設定から作り直す
PROJECT="$SITE_PROJECT"
BUCKET="gs://$SITE_BUCKET"
REGION="$SITE_REGION"

echo "== 0. 課金(Blaze)チェック =="
BILLING=$(gcloud billing projects describe "$PROJECT" --format="value(billingEnabled)" 2>/dev/null || echo "unknown")
if [ "$BILLING" != "True" ]; then
  echo "中止: プロジェクト $PROJECT の課金が有効ではありません(billingEnabled=$BILLING)。"
  echo "Firebaseコンソール → 歯車 → 使用量と請求 → Blazeにアップグレード してから再実行してください。"
  exit 1
fi

echo "== 1. 現行ライブ版を記録(即時ロールバック用) =="
TOKEN=$(gcloud auth print-access-token)
LIVE=$(curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $PROJECT" \
  "https://firebasehosting.googleapis.com/v1beta1/sites/$PROJECT/releases?pageSize=1" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(j.releases?.[0]?.version?.name||"")})')
if [ -n "$LIVE" ]; then
  echo "$LIVE" > .protect-prev-version
  echo "  保存: $LIVE → .protect-prev-version"
else
  echo "  警告: ライブ版を取得できませんでした(ロールバックは再デプロイ方式になります)"
fi

echo "== 2. コンテンツバケットの用意と同期 =="
if ! gcloud storage buckets describe "$BUCKET" --project "$PROJECT" >/dev/null 2>&1; then
  gcloud storage buckets create "$BUCKET" --project "$PROJECT" \
    --location "$REGION" --uniform-bucket-level-access --public-access-prevention
  echo "  作成: $BUCKET(非公開)"
fi
gcloud storage rsync --recursive --delete-unmatched-destination-objects "$SITE_CONTENT" "$BUCKET/$SITE_CONTENT"
gcloud storage rsync --recursive --delete-unmatched-destination-objects "$SITE_AUDIO" "$BUCKET/$SITE_AUDIO"
echo "  同期完了"

echo "== 3. インデックス再生成 =="
node tools/gen-tb-index.js
node tools/gen-pod-index.js
node tools/gen-search-index.js
# インデックスもコンテンツ配下なので再同期
gcloud storage rsync --recursive "$SITE_CONTENT" "$BUCKET/$SITE_CONTENT"

echo "== 4. Functions依存の導入 =="
(cd functions && npm install --no-audit --no-fund)

echo "== 5. 設定差し替えとデプロイ =="
cp firebase.json firebase.unprotected.json
cp firebase.protected.json firebase.json
firebase deploy --only functions,hosting --project "$PROJECT"

echo ""
echo "== 完了 =="
echo "確認:"
echo "  curl -sI https://$PROJECT.web.app/data/modules/A.js | head -1   # → 401 になること"
echo "  curl -sI https://$PROJECT.web.app/data/modules/F.js | head -1   # → 200(LP公開分)"
echo "  ブラウザでログイン → 教材・音声が見えること(初回は自動で1回リロードが走る)"
echo "戻す: bash tools/protect-rollback.sh"
