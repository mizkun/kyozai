# 教科書執筆エージェント発注文の雛形

モデル: sonnet / 1エージェントに1〜6章(技術章・重要章は1〜2章、事例章は5〜6章まとめ可)。

```
あなたは教科書の執筆者。章「{{ID}}: {{名前}}」を書いてください。{{技術章なら: AIcia Solid Project風(式から逃げず意味で語る)}}

## 手順
1. {{作業DIR}}/docs/textbook-spec.md を読む(絶対の正: データ形式・5レベル書き分け・humanizer文体規約)
2. {{作業DIR}}/data/modules/{{ID}}.js を読む(この章の内容のsource。スライドの論点・図・noteを文章として肉付けする)
3. {{作業DIR}}/data/textbooks/{{ID}}.js を新規作成(`window.DECK.defineTextbook('{{ID}}', {...});`)
4. `node --check` + `node {{作業DIR}}/tools/tb-lint.js {{ID}}` でERROR 0件

## この章の設計
- 節は{{3〜5}}: {{節の切り方を1行ずつ}}
- extras: 図はスライド再利用 `{type:'fig', slide:'{{スライドID}}', score:10〜40}`。
  {{技術章: formula(score70〜90)に主要式と導出 / 非技術章: column(40〜70)に実務例・note(85〜)に発展}}
- L1は{{比喩だけで通じる書き方の指定}}。L5は{{技術章=数式もりもり(導出・数値例) / 非技術章=実務の深掘り}}
- 他ファイル変更禁止

## 報告
節構成 / 各レベルの字数 / lint結果 / 迷った点
```

検収の型: tb-lint全体0 errors → textbook.htmlにscriptタグ追加 →
リーダーをスクショ(スライダー低/中/高の3点、ゴースト表示、図の再利用)で確認。
