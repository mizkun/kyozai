#!/bin/bash
# ============================================================
# コンテンツ保護の即時ロールバック(保護前の配信に戻す)
# 使い方: bash tools/protect-rollback.sh
# 第一手段: 切替時に記録した旧Hostingバージョンをそのまま再リリース(約10秒・再アップロード無し)
# 第二手段: 旧バージョンが消えていたら、非保護設定で全ファイルを再デプロイ(数分〜十数分)
# どちらもFunctions自体は残るが、rewriteが消えるため静的配信が優先され、保護前と同じ挙動に戻る
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

source tools/site-config.sh
PROJECT="$SITE_PROJECT"

# 設定ファイルを非保護版へ戻す(ローカル)
if [ -f firebase.unprotected.json ]; then
  cp firebase.unprotected.json firebase.json
  echo "firebase.json を非保護版に戻しました"
fi

# 第一手段: 記録済みの旧バージョンを即時リリース
if [ -f .protect-prev-version ]; then
  PREV=$(cat .protect-prev-version)
  TOKEN=$(gcloud auth print-access-token)
  STATUS=$(curl -s -o /tmp/rollback-res.json -w "%{http_code}" -X POST \
    -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $PROJECT" \
    "https://firebasehosting.googleapis.com/v1beta1/sites/$PROJECT/channels/live/releases?versionName=$PREV")
  if [ "$STATUS" = "200" ]; then
    echo "== 完了(即時) == 旧バージョンを再リリースしました: $PREV"
    echo "確認: curl -sI https://$PROJECT.web.app/data/modules/A.js | head -1   # → 200 に戻ること"
    exit 0
  fi
  echo "旧バージョンの再リリースに失敗(HTTP $STATUS)。再デプロイ方式に切り替えます"
  cat /tmp/rollback-res.json || true
fi

# 第二手段: 非保護設定でフル再デプロイ
firebase deploy --only hosting --project "$PROJECT"
echo "== 完了(再デプロイ) =="
echo "確認: curl -sI https://$PROJECT.web.app/data/modules/A.js | head -1   # → 200 に戻ること"
