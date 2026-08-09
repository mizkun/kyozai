#!/bin/bash
# site.config.js の値をシェル変数として読み出す。各スクリプトから source する。
#   source "$(dirname "$0")/site-config.sh"
# 提供する変数: SITE_PROJECT / SITE_BUCKET / SITE_REGION / SITE_NAME /
#               SITE_CONTENT(コンテンツの相対パス) / SITE_AUDIO(音声の相対パス)
# 未設定の項目は空文字で返る。必須かどうかは呼び出し側が判断する
_cfg_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
eval "$(node -e '
const s = require(process.argv[1] + "/site.config.js");
const d = s.deploy || {};
const q = (v) => String(v == null ? "" : v).replace(/"/g, "\\\"");
console.log(`SITE_PROJECT="${q(d.firebaseProject)}"`);
console.log(`SITE_BUCKET="${q(d.contentBucket)}"`);
console.log(`SITE_REGION="${q(d.region || "asia-northeast1")}"`);
console.log(`SITE_NAME="${q(s.name)}"`);
console.log(`SITE_CONTENT="${q((s.content && s.content.root) || "data")}"`);
console.log(`SITE_AUDIO="${q((s.content && s.content.audioRoot) || "out/audio")}"`);
' "$_cfg_dir")"
if [ -z "$SITE_CONTENT" ]; then
  echo "site.config.js を読めませんでした" >&2
  exit 1
fi
