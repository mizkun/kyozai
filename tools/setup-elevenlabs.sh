#!/usr/bin/env bash
# ============================================================
# ElevenLabs APIキーを .env に登録して疎通確認する
# 使い方(自分のターミナルで):
#   bash tools/setup-elevenlabs.sh          … キーを非表示入力で聞かれる(推奨)
#   bash tools/setup-elevenlabs.sh <APIキー> … 引数渡し(履歴に残るので注意)
# 登録先: プロジェクト直下の .env (ELEVENLABS_API_KEY=…)
# .env は Firebase デプロイから除外済み(firebase.json の "**/.*")
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

KEY="${1:-}"
if [ -z "$KEY" ]; then
  if [ -t 0 ]; then
    read -r -s -p "ElevenLabs APIキーを貼り付けてEnter(画面には表示されません): " KEY
    echo
  else
    echo "使い方: bash tools/setup-elevenlabs.sh <APIキー>(または対話ターミナルで実行)" >&2
    exit 1
  fi
fi
if [ -z "$KEY" ]; then
  echo "❌ キーが空です" >&2
  exit 1
fi

# 前後の空白・改行を除去(コピペ対策)
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"

# 疎通確認 — 権限を絞ったキーでも通るよう複数エンドポイントで試す
TMP="$(mktemp)"
OK_EP=""
for EP in user models voices; do
  CODE=$(curl -s -o "$TMP" -w '%{http_code}' -H "xi-api-key: $KEY" "https://api.elevenlabs.io/v1/$EP" || echo "000")
  if [ "$CODE" = "200" ]; then OK_EP="$EP"; break; fi
  echo "  /v1/$EP → HTTP $CODE: $(head -c 200 "$TMP")" >&2
done
if [ -z "$OK_EP" ]; then
  echo "❌ どのエンドポイントでも認証できませんでした。" >&2
  echo "   ・invalid_api_key の場合: キーの値が違います(コピーし直してください)" >&2
  echo "   ・missing_permissions の場合: キーの権限不足です。ElevenLabsのAPI Keys画面で" >&2
  echo "     「Text to Speech」「Voices: Read」を有効にするか、制限なし(Full access)のキーを作ってください" >&2
  rm -f "$TMP"
  exit 1
fi

# .env を更新(既存の他の行は保持)
touch .env
grep -v '^ELEVENLABS_API_KEY=' .env > .env.tmp || true
printf 'ELEVENLABS_API_KEY=%s\n' "$KEY" >> .env.tmp
mv .env.tmp .env
chmod 600 .env

if [ "$OK_EP" = "user" ]; then
  node -e "
const j = require('$TMP');
const s = j.subscription || {};
const used = (s.character_count || 0).toLocaleString();
const limit = (s.character_limit || 0).toLocaleString();
console.log('✅ 登録完了: .env に保存しました(権限600)');
console.log('   プラン: ' + (s.tier || '不明') + ' / 今月の文字数: ' + used + ' / ' + limit);
" 2>/dev/null || echo "✅ 登録完了: .env に保存しました(権限600)"
else
  echo "✅ 登録完了: .env に保存しました(権限600)"
  echo "   ※ /v1/$OK_EP で認証OK(クォータ表示はUser権限が無いため省略)"
fi
rm -f "$TMP"
