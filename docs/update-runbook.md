# 一括更新ランブック(要更新項目のリフレッシュ)

時事パート(asOf付き)が古くなったとき、一括で「裏取り→更新→時点繰り上げ」するための手順。
「講義の前に最新化したい」「半年に1回のメンテ」のタイミングで回す。

## 0. 一発で回す(推奨)

以下の§1〜3を全自動で通すパイプラインがある:

```
node tools/update-all.js --dry-run   # まず対象と規模を確認(何もしない)
node tools/update-all.js             # 洗い出し→ユニット毎にエージェント発注→lint→音声再生成→デプロイ
```

- 既定: stale(6ヶ月経過)のみ・sonnet・最大10ユニット/回。全オプションはファイル冒頭のコメント参照
  (`--months 3` / `--units K,AG` / `--limit 5` / `--model opus` / `--include-suspects` / `--no-deploy` / `--no-tts`)
- 各ユニットの更新エージェントのログは `.update-logs/` に残る(デプロイ対象外)
- lintが通らないユニットがあるとデプロイを見送る。ログを見て `--units` で該当だけ再実行
- 11ユニット以上ある場合は持ち越しになる。もう一度実行すると続きから回る

以下は手動で回す場合(またはパイプラインの中身の説明)。

## 1. 対象の洗い出し(機械)

```
node tools/freshness.js --json > /tmp/fresh.json
```

- `stale`: asOfから閾値(既定6ヶ月)以上経過した項目。`--months 3` で厳しくできる
- `suspects`: asOf無しなのに時事語を含む項目(時点マーク漏れ、または新規追加分の付け忘れ)

## 2. ユニット単位でエージェントに発注(Sonnet)

staleを `unit` でグループ化し、1ユニット=1エージェントで発注する。発注文の骨子:

```
ユニット {ID} の時事コンテンツを最新化する。対象: {stale項目一覧(id / kind / asOf)}
1. 各項目の sources / note のURLをWebFetchし、記述が現状と一致するか確認する
   (リンク切れならWebSearchで公式の後継ページを探す。見つからなければ記述を保守化)
2. 変わっていない → 変更せず asOf も据え置き(「◯年◯月時点」の表示は正しいまま)
3. 変わっていた → 本文を新しい事実に更新し、sources を新URLに差し替え(WebFetchで実在確認)、
   asOf を新しい情報の時点に繰り上げる。断定規律は既存どおり
   (発表=「開始すると発表」、出典の時点より強い断定をしない)
4. 数値を更新したら、スライド⇔音声原稿⇔教科書⇔Podcastの4面で同じ数値になっているか横断確認
5. 完了条件: node tools/lint.js {ID} / tb-lint / script-lint / podcast-lint すべて0 errors
6. 報告: 項目ごとに {変更なし | 更新(旧→新) | 出典消失で保守化} の一覧
```

## 3. 仕上げ(機械)

```
node tools/lint.js && node tools/tb-lint.js && node tools/script-lint.js && node tools/podcast-lint.js
node tools/freshness.js        # staleが解消(または据え置きの判断が記録)されたか確認
firebase deploy --only hosting # 公開している場合
```

## 注意
- **歴史的事例のasOfは「情報の時点」であって「賞味期限」ではない**。確認して変化が無ければ据え置きが正解(毎回asOfを今日に書き換えない — 出典の時点を偽ることになる)
- 音声(out/audio)を生成済みの場合、原稿を更新したユニットは `node tools/tts.js {ID} --force` で再生成する

## 4. 日常メンテの道具箱

- `zsh tools/health-check.sh` — 総合ヘルスチェック(lint4種/構文/禁止語/擬人化比喩/レベル機構残存/freshness/原稿同期/音声資産/描画スモーク)。全部通れば安心してデプロイできる
- `node tools/shots.js <スライドID...>` — ヘッドレスChromeでスライドを撮影(要: `npm i puppeteer-core`)。`#present=ID`を開いて描画確認+スクショ保存。図を変えたら必ず実見する
- lintの図ジオメトリ検査は「viewBoxはみ出し」「文字同士の重なり」「文字の枠はみ出し」を機械検出する(raw SVG含む)。図中テキストの折り返しは文節対応(figures.jsのwrapLines) — 不自然な折りを見つけたら文言側で調整するか、authored配列(sub: ['1行目','2行目'])で明示する
- 音声の全量生成: `for u in $(ls out/scripts | sed 's/\.json$//'); do node tools/tts.js $u; done`(既存ファイルはスキップされる)。Podcastは `for u in $(ls data/podcasts | sed 's/\.js$//'); do node tools/tts-podcast.js $u; done`。原稿を変えたユニットは該当mp3を消してから再実行(またはtts.js --force)


## 週次AIニュースの更新(毎週)

1. リサーチ+原稿: エージェントに依頼 — 「今週のAIニュースを一次情報で裏取りして `data/news/YYYY-MM-DD.js` を作成。`data/news/index.js` の `newsIssues`(**headlines: 記事タイトル4本も含める** — ホームの号カードが使う)と `latestNewsIssue` も更新。旧号の `audio` は週付きアーカイブ(`out/audio/news/YYYY-MM-DD.mp3`)へ差し替え。形式は現行アーカイブ準拠、発話に括弧記号なし、1,700〜2,200字、裏取り不能は不採用」
2. 検査: `node tools/news-workflow.js --issue YYYY-MM-DD`。公開前にURLまで見る場合は `node tools/news-workflow.js --issue YYYY-MM-DD --check-urls`
3. 音声生成: `node tools/tts-news.js --issue YYYY-MM-DD`(最新号なら `latest.mp3` と週付きアーカイブを出力、約2,000クレジット)
4. 公開: `bash tools/deploy.sh`(ホーム/ニュース/Podcastに自動反映)

### ニュース原稿の採用基準

- 一次情報URL、または一次情報に近い大手媒体URLが実在すること
- 「本当にその週の出来事か」を確認すること。記事日付が号の週から大きく離れる場合は、なぜ今週扱うのかを本文で説明する
- 各記事に `relatedUnits` を必ず付ける。ニュース内の知らない言葉から既存教科書へ戻る導線が体験の芯
- `terms` は記事中に実際に出てくる語だけにする。飾りのタグにしない
- 出典の時点より強い断定をしない。発表は「発表」、計画は「計画」、報道は「報じられた」と書き分ける
