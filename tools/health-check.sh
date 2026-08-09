#!/bin/zsh
# 総合ヘルスチェック — デプロイ前に全項目パスさせる
# スクリプトの位置からリポジトリルートを解決(worktreeでも正しいツリーを検査する)
# サイト固有の検査(禁止語・文体の規約など)は tools/health-check-site.sh に置くと
# このスクリプトが最後に呼び出す。エンジン共通の検査だけをここに書くこと。
cd "$(dirname "$0")/.."
source tools/site-config.sh
C="$SITE_CONTENT"     # コンテンツの相対パス(既定 content/ 。このサイトでは data/)
A="$SITE_AUDIO"       # 音声の相対パス
PASS=0; FAIL=0
ok()   { echo "  ✓ $1"; PASS=$((PASS+1)); }
bad()  { echo "  ✗ $1"; FAIL=$((FAIL+1)); }
skip() { echo "  - $1"; }

echo "== 1. Lintスイート =="
for t in lint tb-lint script-lint podcast-lint; do
  out=$(node tools/$t.js 2>&1 | tail -1)
  echo "$out" | grep -q "0 errors / 0 warnings" && ok "$t: $out" || bad "$t: $out"
done

echo "== 2. 構文(全データ+JS) =="
sf=0
for f in $C/modules/*.js $C/scripts/*.js $C/podcasts/*.js $C/textbooks/*.js $C/registry.js $C/shared.js site.config.js js/*.js tools/*.js; do
  [ -e "$f" ] || continue
  node --check "$f" 2>/dev/null || { bad "syntax: $f"; sf=1; }
done
[ $sf -eq 0 ] && ok "全ファイル構文OK"

echo "== 3. 設定の同期とユニットテスト =="
out=$(node tools/gen-config.js --check 2>&1)
[ $? -eq 0 ] && ok "生成物が site.config.js と同期(manifest/functions.env/rules)" || bad "設定が未同期 → node tools/gen-config.js"
for t in tests/*.test.js; do
  res=$(node "$t" 2>&1 | tail -1)
  echo "$res" | grep -q "all tests passed" && ok "$(basename $t): $res" || bad "$(basename $t): $res"
done

echo "== 4. 設定の一元化(エンジンにサイト固有値が残っていないこと) =="
sname=$(node -e "console.log(require('./site.config.js').name)")
n=$(grep -rn "$sname" js/ css/ *.html admin/*.html 2>/dev/null | grep -v 'data-site-name\|data-page\|<title' | wc -l | tr -d ' ')
[ "$n" = "0" ] && ok "サイト名のハードコード: 0件(site.config.js が正)" || bad "サイト名の直書き: ${n}件"
# HTMLの静的タグ(registry等)と content.root は一致していなければならない
n=$(grep -rhoE 'src="[a-z]+/(registry|shared|courses|featured|pod-index|tb-index|changelog)\.js"' *.html admin/*.html 2>/dev/null | grep -vc "src=\"$C/" || true)
[ "$n" = "0" ] && ok "HTMLのコンテンツパスが content.root('$C')と一致" || bad "HTMLの静的タグが content.root と不一致: ${n}件"
# js/ と tools/ にコンテンツパスの直書きが無いこと
# 除外: paths.js の既定値フォールバック / protect-e2e.js は本番HTTPパスの検証
n=$(grep -rn "'data/\|\"data/\|\`data/\|'out/audio\|\"out/audio\|\`out/audio" js/*.js tools/*.js 2>/dev/null \
  | grep -v "^tools/paths.js:\|^tools/protect-e2e.js:\|^tools/export-engine.js:" \
  | grep -v "|| 'data'\||| 'out/audio'" | wc -l | tr -d ' ')
[ "$n" = "0" ] && ok "js/・tools/ のコンテンツパス直書き: 0件" || bad "パス直書き: ${n}件"

echo "== 5. 鮮度と保守DB =="
node tools/freshness.js > /tmp/fresh.txt 2>&1
stale=$(grep -o "★要更新(6ヶ月以上経過): [0-9]*件" /tmp/fresh.txt | grep -o "[0-9]*" | tail -1)
ok "stale ${stale:-0}件(更新候補 — freshness.jsで一覧)"
node tools/maintenance.js --check > /tmp/maint.txt 2>&1 && ok "$(cat /tmp/maint.txt)" || bad "maintenance.json: $(cat /tmp/maint.txt)"
due=$(node tools/maintenance.js --due 2>/dev/null | head -1)
echo "  保守DB: ${due}"

echo "== 6. 生成物の同期 =="
if ls out/scripts/*.json >/dev/null 2>&1; then
  newest_src=$(ls -t $C/scripts/*.js | head -1)
  newest_out=$(ls -t out/scripts/*.json | head -1)
  [ "$newest_out" -nt "$newest_src" ] && ok "out/scripts はデータより新しい(同期済み)" || bad "out/scripts が古い → node tools/export-scripts.js"
else
  skip "out/scripts 未生成(node tools/export-scripts.js で作る)"
fi

echo "== 7. 音声資産(任意) =="
nar=$(ls -d $A/*/ 2>/dev/null | wc -l | tr -d ' ')
pod=$(ls $A/podcast/*.mp3 2>/dev/null | wc -l | tr -d ' ')
if [ "$nar" = "0" ] && [ "$pod" = "0" ]; then
  skip "音声なし(tools/tts.js で生成できる。無くても全ページ動く)"
else
  ok "ナレーション ${nar}ユニット / Podcast ${pod}本"
fi

echo "== 8. ヘッドレス描画スモーク =="
if node -e "require('puppeteer-core')" 2>/dev/null; then
  first=$(node -e "
    const fs=require('fs'),vm=require('vm'),{content}=require('./tools/paths');
    const s={window:{DECK:{}}};vm.createContext(s);
    vm.runInContext(fs.readFileSync(content('registry.js'),'utf8'),s);
    console.log((s.window.DECK.registry[0]||{}).id||'');
  ")
  res=$(node tools/shots.js "$first-1" 2>&1)
  echo "$res" | grep -q "FAIL" && bad "描画スモーク: $res" || ok "描画スモークOK($first-1)"
else
  skip "スキップ(puppeteer-core未導入。npm i puppeteer-core で有効化)"
fi

# サイト固有の検査(あれば)
if [ -f tools/health-check-site.sh ]; then
  echo "== 9. サイト固有の検査 =="
  source tools/health-check-site.sh
fi

echo ""
echo "==== 結果: PASS=$PASS FAIL=$FAIL ===="
exit $FAIL
