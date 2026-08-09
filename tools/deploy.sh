#!/bin/bash
# デプロイ+旧バージョン削除(Hosting無料枠10GB対策)。使い方: bash tools/deploy.sh
set -e
cd "$(dirname "$0")/.."
source tools/site-config.sh
node tools/gen-config.js
node tools/gen-tb-index.js
node tools/gen-pod-index.js
node tools/gen-search-index.js
# コンテンツ保護切替済み(2026-07-15): data/ と out/audio/ の配信正本は非公開GCSバケット。
# Hostingは静的ページのみなので、教材更新はこのrsyncで届く(差分のみ転送・失敗時はset -eで中断)
gcloud storage rsync --recursive --delete-unmatched-destination-objects "$SITE_CONTENT" "gs://$SITE_BUCKET/$SITE_CONTENT"
gcloud storage rsync --recursive --delete-unmatched-destination-objects "$SITE_AUDIO" "gs://$SITE_BUCKET/$SITE_AUDIO"
firebase deploy --only hosting --project "$SITE_PROJECT" 2>&1 | grep -E "Hosting URL|Error" | tail -1
SITE_PROJECT="$SITE_PROJECT" node - <<'JS'
const {execSync}=require('child_process');
const TOKEN=execSync('gcloud auth print-access-token').toString().trim();
const PROJECT=process.env.SITE_PROJECT;
const H={Authorization:'Bearer '+TOKEN,'x-goog-user-project':PROJECT};
const SITE='sites/'+PROJECT;
(async()=>{
  const rel=await (await fetch(`https://firebasehosting.googleapis.com/v1beta1/${SITE}/releases?pageSize=1`,{headers:H})).json();
  const live=rel.releases&&rel.releases[0]&&rel.releases[0].version.name;
  if(!live){console.log('release取得失敗 — 削除スキップ');return;}
  let versions=[],pageToken='';
  do{
    const j=await (await fetch(`https://firebasehosting.googleapis.com/v1beta1/${SITE}/versions?pageSize=100&pageToken=${pageToken}`,{headers:H})).json();
    versions=versions.concat(j.versions||[]);pageToken=j.nextPageToken||'';
  }while(pageToken);
  let deleted=0,freed=0;
  for(const v of versions){
    if(v.name===live)continue;
    const r=await fetch(`https://firebasehosting.googleapis.com/v1beta1/${v.name}`,{method:'DELETE',headers:H});
    if(r.ok){deleted++;freed+=(+v.versionBytes||0);}
  }
  console.log(`旧バージョン削除 ${deleted}件 / ${(freed/1e9).toFixed(2)}GB解放`);
})();
JS
