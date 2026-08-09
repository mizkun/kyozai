/* ============================================================
   F. ハルシネーション(見本モジュール — 迷ったらこれに合わせる)
   構成: 原因1枚 → 誤解3枚 → 改善1枚 → 数式 → 実例 → 防ぎ方 → まとめ
   ============================================================ */
window.DECK.defineSlides('F', [

  {
    id: 'F-1',
    title: '「検索」ではなく「知識の再構成」',
    msg: '検索は該当データを取り出す工程、生成は学習した重みから続きを再構成する工程 — 別物です',
    body: { figure: {
      svg: `<svg viewBox="0 0 1140 330" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="10" y="36" width="540" height="230" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="280" y="80" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent2)">検索(Excel・データベース)</text>
        <text x="280" y="128" text-anchor="middle" font-size="21" fill="#1A1A1A">保存されたデータの中から</text>
        <text x="280" y="160" text-anchor="middle" font-size="21" fill="#1A1A1A">該当する行を探して、そのまま出す</text>
        <rect x="50" y="188" width="460" height="52" rx="8" fill="#FFFFFF" stroke="#D8DAE0"/>
        <text x="280" y="221" text-anchor="middle" font-size="20" fill="#666666">見つからなければ「該当なし」と言える</text>
        <rect x="590" y="36" width="540" height="230" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="860" y="80" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">生成AI(記憶からの再構成)</text>
        <text x="860" y="128" text-anchor="middle" font-size="21" fill="#1A1A1A">読んだものの記憶をたよりに</text>
        <text x="860" y="160" text-anchor="middle" font-size="21" fill="#1A1A1A">「それらしい続き」を組み立てる</text>
        <rect x="630" y="188" width="460" height="52" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="860" y="221" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">材料が無くても、埋めてしまう</text>
        <g>
          <text x="280" y="302" text-anchor="middle" font-size="19" fill="#999999">内部: 索引を引いて、一致する行を返す(決定的)</text>
          <text x="860" y="302" text-anchor="middle" font-size="19" fill="#999999">内部: 学習した重みから「次の1語」を選び続ける(確率的)</text>
        </g>
      </svg>`,
      svgPortrait: `<svg viewBox="0 0 520 596" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="20" y="16" width="480" height="220" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="58" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent2)">検索(Excel・データベース)</text>
        <text x="260" y="100" text-anchor="middle" font-size="21" fill="#1A1A1A">保存されたデータの中から</text>
        <text x="260" y="130" text-anchor="middle" font-size="21" fill="#1A1A1A">該当する行を探して、そのまま出す</text>
        <rect x="48" y="152" width="424" height="52" rx="8" fill="#FFFFFF" stroke="#D8DAE0"/>
        <text x="260" y="185" text-anchor="middle" font-size="20" fill="#666666">見つからなければ「該当なし」と言える</text>
        <text x="260" y="266" text-anchor="middle" font-size="19" fill="#999999">内部: 索引を引いて、一致する行を返す(決定的)</text>
        <rect x="20" y="294" width="480" height="220" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="260" y="336" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">生成AI(記憶からの再構成)</text>
        <text x="260" y="378" text-anchor="middle" font-size="21" fill="#1A1A1A">読んだものの記憶をたよりに</text>
        <text x="260" y="408" text-anchor="middle" font-size="21" fill="#1A1A1A">「それらしい続き」を組み立てる</text>
        <rect x="48" y="430" width="424" height="52" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="463" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">材料が無くても、埋めてしまう</text>
        <text x="260" y="544" text-anchor="middle" font-size="19" fill="#999999">内部: 学習した重みから「次の1語」を</text>
        <text x="260" y="570" text-anchor="middle" font-size="19" fill="#999999">選び続ける(確率的)</text>
      </svg>`,
    } },
    point: '「無い」と言えず埋めてしまう — これがハルシネーションの正体',
    note: '比喩: 記憶だけで答える人。住所を暗記で言うと番地がそれらしく間違うのと同じ。工程の違いを強調しつつ、数式で深掘りしたい人にはこのあとF-6を',
  },

  {
    id: 'F-2',
    title: '誤解①: Excelと同じ道具だと思っている',
    msg: '決定的なExcelと確率的なAI — 答えが揺らぐのは故障でなく仕様です',
    body: { figure: {
      svg: `<svg viewBox="0 0 1140 300" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="20" y="52" width="240" height="64" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="140" y="92" text-anchor="middle" font-size="21" fill="#1A1A1A">同じ入力</text>
        <line x1="268" y1="84" x2="322" y2="84" stroke="#999999" stroke-width="3"/>
        <polygon points="322,75 340,84 322,93" fill="#999999"/>
        <rect x="348" y="52" width="280" height="64" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="488" y="92" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent2)">Excel(決定的)</text>
        <line x1="636" y1="84" x2="690" y2="84" stroke="#999999" stroke-width="3"/>
        <polygon points="690,75 708,84 690,93" fill="#999999"/>
        <rect x="716" y="52" width="404" height="64" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="918" y="92" text-anchor="middle" font-size="21" fill="#1A1A1A">100回やっても同じ答え</text>
        <rect x="20" y="184" width="240" height="64" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="140" y="224" text-anchor="middle" font-size="21" fill="#1A1A1A">同じ入力</text>
        <line x1="268" y1="216" x2="322" y2="216" stroke="#999999" stroke-width="3"/>
        <polygon points="322,207 340,216 322,225" fill="#999999"/>
        <rect x="348" y="184" width="280" height="64" rx="8" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="488" y="224" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">生成AI(確率的)</text>
        <line x1="636" y1="216" x2="690" y2="216" stroke="#999999" stroke-width="3"/>
        <polygon points="690,207 708,216 690,225" fill="#999999"/>
        <rect x="716" y="184" width="404" height="64" rx="8" fill="#FFFFFF" stroke="var(--accent)" stroke-width="1.5"/>
        <text x="918" y="224" text-anchor="middle" font-size="21" fill="var(--accent)">毎回すこし違う答え</text>
        <text x="570" y="292" text-anchor="middle" font-size="19" fill="#999999">温度(temperature)を下げても「決定的」にはならない — 分布から選ぶ構造は同じ</text>
      </svg>`,
      svgPortrait: `<svg viewBox="0 0 520 686" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="70" y="20" width="380" height="56" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="56" text-anchor="middle" font-size="21" fill="#1A1A1A">同じ入力</text>
        <line x1="260" y1="82" x2="260" y2="100" stroke="#999999" stroke-width="3"/>
        <polygon points="252,100 260,114 268,100" fill="#999999"/>
        <rect x="70" y="118" width="380" height="56" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="154" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent2)">Excel(決定的)</text>
        <line x1="260" y1="180" x2="260" y2="198" stroke="#999999" stroke-width="3"/>
        <polygon points="252,198 260,212 268,198" fill="#999999"/>
        <rect x="70" y="216" width="380" height="56" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="252" text-anchor="middle" font-size="21" fill="#1A1A1A">100回やっても同じ答え</text>
        <rect x="70" y="330" width="380" height="56" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="366" text-anchor="middle" font-size="21" fill="#1A1A1A">同じ入力</text>
        <line x1="260" y1="392" x2="260" y2="410" stroke="#999999" stroke-width="3"/>
        <polygon points="252,410 260,424 268,410" fill="#999999"/>
        <rect x="70" y="428" width="380" height="56" rx="8" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="260" y="464" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">生成AI(確率的)</text>
        <line x1="260" y1="490" x2="260" y2="508" stroke="#999999" stroke-width="3"/>
        <polygon points="252,508 260,522 268,508" fill="#999999"/>
        <rect x="70" y="526" width="380" height="56" rx="8" fill="#FFFFFF" stroke="var(--accent)" stroke-width="1.5"/>
        <text x="260" y="562" text-anchor="middle" font-size="21" fill="var(--accent)">毎回すこし違う答え</text>
        <text x="260" y="630" text-anchor="middle" font-size="19" fill="#999999">温度(temperature)を下げても「決定的」にはならない</text>
        <text x="260" y="656" text-anchor="middle" font-size="19" fill="#999999">— 分布から選ぶ構造は同じ</text>
      </svg>`,
    } },
    point: '「間違えない道具」ではなく「検算を前提に使う道具」と捉える',
    note: 'B章「Excelは間違えないのにAIはなぜ間違える?」の回収。カテゴリ違いの道具に同じ期待をすると事故る、という話に着地させる',
  },

  {
    id: 'F-3',
    title: '誤解②: 賢ければ何でも答えられるはず',
    msg: '試験は世界共通の知識で解ける。仕事はあなたの会社の文脈が要る — 渡していない情報は使えません',
    body: { figure: {
      svg: `<svg viewBox="0 0 1140 300" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="10" y="36" width="540" height="230" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="280" y="80" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent2)">試験の問い(ローコンテクスト)</text>
        <text x="280" y="128" text-anchor="middle" font-size="23" fill="#1A1A1A">「関ヶ原の戦いは何年?」</text>
        <text x="280" y="162" text-anchor="middle" font-size="20" fill="#666666">答えは世界共通の知識の中にある</text>
        <rect x="50" y="188" width="460" height="52" rx="8" fill="#FFFFFF" stroke="#D8DAE0"/>
        <text x="280" y="221" text-anchor="middle" font-size="20" fill="#666666">資料なしで正解できる ─ ここは得意</text>
        <rect x="590" y="36" width="540" height="230" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="860" y="80" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">仕事の問い(ハイコンテクスト)</text>
        <text x="860" y="128" text-anchor="middle" font-size="23" fill="#1A1A1A">「うちの来期の重点戦略は?」</text>
        <text x="860" y="162" text-anchor="middle" font-size="20" fill="#666666">答えはあなたの会社の中にしかない</text>
        <rect x="630" y="188" width="460" height="52" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="860" y="221" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">資料を渡さなければ、答えようがない</text>
      </svg>`,
      svgPortrait: `<svg viewBox="0 0 520 528" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="20" y="16" width="480" height="230" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="60" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent2)">試験の問い(ローコンテクスト)</text>
        <text x="260" y="108" text-anchor="middle" font-size="23" fill="#1A1A1A">「関ヶ原の戦いは何年?」</text>
        <text x="260" y="142" text-anchor="middle" font-size="20" fill="#666666">答えは世界共通の知識の中にある</text>
        <rect x="48" y="168" width="424" height="52" rx="8" fill="#FFFFFF" stroke="#D8DAE0"/>
        <text x="260" y="201" text-anchor="middle" font-size="20" fill="#666666">資料なしで正解できる ─ ここは得意</text>
        <rect x="20" y="276" width="480" height="230" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="260" y="320" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">仕事の問い(ハイコンテクスト)</text>
        <text x="260" y="368" text-anchor="middle" font-size="23" fill="#1A1A1A">「うちの来期の重点戦略は?」</text>
        <text x="260" y="402" text-anchor="middle" font-size="20" fill="#666666">答えはあなたの会社の中にしかない</text>
        <rect x="48" y="428" width="424" height="52" rx="8" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="461" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">資料を渡さなければ、答えようがない</text>
      </svg>`,
    } },
    point: '賢さの問題ではなく、コンテクスト(手元の資料)の問題',
    note: '鉄板フレーズ: 「東大理三に受かる人でも、あなたの会社の来期戦略には答えられない」。D章のコンテクストウィンドウと接続する',
  },

  {
    id: 'F-4',
    title: '誤解③: 昔の無料版で「使えない」と判断',
    msg: '2023年の無料版の記憶のまま、2026年の最上位モデルを評価していませんか',
    body: { figure: { svg: `<svg viewBox="0 0 1140 430" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<line x1="90" y1="240" x2="1060" y2="240" stroke="#D8DAE0" stroke-width="3"/>
<polygon points="1060,232 1076,240 1060,248" fill="#D8DAE0"/>
<text x="1076" y="216" text-anchor="end" font-size="19" fill="#999999">モデルの世代</text>
<g fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2.5">
  <circle cx="220" cy="240" r="9"/>
  <circle cx="470" cy="240" r="9"/>
  <circle cx="720" cy="240" r="9"/>
</g>
<circle cx="950" cy="240" r="12" fill="var(--accent)"/>
<text x="220" y="290" text-anchor="middle" font-size="19" fill="#999999">2年前の世代</text>
<text x="470" y="290" text-anchor="middle" font-size="19" fill="#999999">1年前の世代</text>
<text x="720" y="290" text-anchor="middle" font-size="19" fill="#999999">数ヶ月前</text>
<text x="950" y="290" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">今の最上位</text>
<rect x="110" y="120" width="240" height="70" rx="10" fill="#EFEFF2" stroke="#D8DAE0" stroke-width="2"/>
<text x="230" y="150" text-anchor="middle" font-size="19" fill="#999999">「前に試してダメだった」</text>
<text x="230" y="176" text-anchor="middle" font-size="19" fill="#999999">その記憶はこの辺の話</text>
<line x1="230" y1="190" x2="222" y2="226" stroke="#999999" stroke-width="2" stroke-dasharray="5 5"/>
<rect x="810" y="98" width="280" height="92" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="950" y="132" text-anchor="middle" font-size="19" font-weight="bold" fill="var(--accent)">判断はここでやり直す</text>
<text x="950" y="160" text-anchor="middle" font-size="19" fill="#666666">最上位を1ヶ月だけ課金して</text>
<text x="950" y="182" text-anchor="middle" font-size="19" fill="#666666">本気で使ってみる</text>
<line x1="950" y1="190" x2="950" y2="224" stroke="var(--accent)" stroke-width="2.5"/>
<polygon points="942,224 950,238 958,224" fill="var(--accent)"/>
<text x="565" y="380" text-anchor="middle" font-size="19" fill="#999999">検索統合・引用表示も世代ごとに標準化 — 誤答の頻度は下がり続けている</text>
</svg>`,
    svgPortrait: `<svg viewBox="0 0 520 672" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<line x1="70" y1="36" x2="70" y2="556" stroke="#D8DAE0" stroke-width="3"/>
<polygon points="62,556 70,572 78,556" fill="#D8DAE0"/>
<text x="94" y="568" font-size="19" fill="#999999" stroke="#FFFFFF" stroke-width="5" paint-order="stroke" stroke-linejoin="round">モデルの世代</text>
<g fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2.5">
  <circle cx="70" cy="80" r="9"/>
  <circle cx="70" cy="230" r="9"/>
  <circle cx="70" cy="310" r="9"/>
</g>
<circle cx="70" cy="400" r="12" fill="var(--accent)"/>
<text x="100" y="87" font-size="19" fill="#999999">2年前の世代</text>
<rect x="100" y="106" width="270" height="72" rx="10" fill="#EFEFF2" stroke="#D8DAE0" stroke-width="2"/>
<text x="235" y="136" text-anchor="middle" font-size="19" fill="#999999">「前に試してダメだった」</text>
<text x="235" y="162" text-anchor="middle" font-size="19" fill="#999999">その記憶はこの辺の話</text>
<line x1="104" y1="108" x2="78" y2="87" stroke="#999999" stroke-width="2" stroke-dasharray="5 5"/>
<text x="100" y="237" font-size="19" fill="#999999">1年前の世代</text>
<text x="100" y="317" font-size="19" fill="#999999">数ヶ月前</text>
<text x="100" y="408" font-size="20" font-weight="bold" fill="var(--accent)">今の最上位</text>
<rect x="100" y="428" width="330" height="98" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="265" y="462" text-anchor="middle" font-size="19" font-weight="bold" fill="var(--accent)">判断はここでやり直す</text>
<text x="265" y="490" text-anchor="middle" font-size="19" fill="#666666">最上位を1ヶ月だけ課金して</text>
<text x="265" y="512" text-anchor="middle" font-size="19" fill="#666666">本気で使ってみる</text>
<line x1="100" y1="444" x2="81" y2="407" stroke="var(--accent)" stroke-width="2.5"/>
<text x="260" y="616" text-anchor="middle" font-size="19" fill="#999999">検索統合・引用表示も世代ごとに標準化</text>
<text x="260" y="642" text-anchor="middle" font-size="19" fill="#999999">— 誤答の頻度は下がり続けている</text>
</svg>` } },
    point: '判断は「今の最上位モデル」で — 評価をやり直す価値は十分ある',
    note: 'J章「経験は数ヶ月でリセット」と接続。挙手を取る: 「無料版だけで判断した人、正直にどうぞ」で笑いに変える',
  },

  {
    id: 'F-5',
    title: 'なぜ「嘘」は減ってきたのか',
    msg: '「記憶で答える」の前と後に、資料を取りに行く工程と出典を示す工程が足されてきた',
    body: { figure: {
      svg: `<svg viewBox="0 0 1140 280" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="10" y="60" width="240" height="160" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="130" y="108" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">素のLLM</text>
        <text x="130" y="146" text-anchor="middle" font-size="19" fill="#666666">記憶だけで答える</text>
        <text x="130" y="174" text-anchor="middle" font-size="19" fill="#666666">(2022年頃の体験)</text>
        <line x1="258" y1="140" x2="284" y2="140" stroke="#999999" stroke-width="3"/>
        <polygon points="284,131 300,140 284,149" fill="#999999"/>
        <rect x="300" y="60" width="240" height="160" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="420" y="108" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">+ 検索統合</text>
        <text x="420" y="146" text-anchor="middle" font-size="19" fill="#666666">Webで調べてから</text>
        <text x="420" y="174" text-anchor="middle" font-size="19" fill="#666666">答える(グラウンディング)</text>
        <line x1="548" y1="140" x2="574" y2="140" stroke="#999999" stroke-width="3"/>
        <polygon points="574,131 590,140 574,149" fill="#999999"/>
        <rect x="590" y="60" width="240" height="160" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="710" y="108" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">+ RAG</text>
        <text x="710" y="146" text-anchor="middle" font-size="19" fill="#666666">社内資料を取りに</text>
        <text x="710" y="174" text-anchor="middle" font-size="19" fill="#666666">行ってから答える</text>
        <line x1="838" y1="140" x2="864" y2="140" stroke="#999999" stroke-width="3"/>
        <polygon points="864,131 880,140 864,149" fill="#999999"/>
        <rect x="880" y="60" width="250" height="160" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="1005" y="108" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">+ 引用の強制</text>
        <text x="1005" y="146" text-anchor="middle" font-size="19" fill="#666666">出典つきで答える</text>
        <text x="1005" y="174" text-anchor="middle" font-size="19" fill="#666666">確かめられる形に</text>
      </svg>`,
      svgPortrait: `<svg viewBox="0 0 520 664" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="70" y="20" width="380" height="124" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="64" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">素のLLM</text>
        <text x="260" y="98" text-anchor="middle" font-size="19" fill="#666666">記憶だけで答える</text>
        <text x="260" y="126" text-anchor="middle" font-size="19" fill="#666666">(2022年頃の体験)</text>
        <line x1="260" y1="150" x2="260" y2="168" stroke="#999999" stroke-width="3"/>
        <polygon points="252,168 260,182 268,168" fill="#999999"/>
        <rect x="70" y="188" width="380" height="124" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="232" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">+ 検索統合</text>
        <text x="260" y="266" text-anchor="middle" font-size="19" fill="#666666">Webで調べてから</text>
        <text x="260" y="294" text-anchor="middle" font-size="19" fill="#666666">答える(グラウンディング)</text>
        <line x1="260" y1="318" x2="260" y2="336" stroke="#999999" stroke-width="3"/>
        <polygon points="252,336 260,350 268,336" fill="#999999"/>
        <rect x="70" y="356" width="380" height="124" rx="10" fill="#F6F6F8" stroke="#D8DAE0"/>
        <text x="260" y="400" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">+ RAG</text>
        <text x="260" y="434" text-anchor="middle" font-size="19" fill="#666666">社内資料を取りに</text>
        <text x="260" y="462" text-anchor="middle" font-size="19" fill="#666666">行ってから答える</text>
        <line x1="260" y1="486" x2="260" y2="504" stroke="#999999" stroke-width="3"/>
        <polygon points="252,504 260,518 268,504" fill="#999999"/>
        <rect x="70" y="524" width="380" height="124" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="260" y="568" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">+ 引用の強制</text>
        <text x="260" y="602" text-anchor="middle" font-size="19" fill="#666666">出典つきで答える</text>
        <text x="260" y="630" text-anchor="middle" font-size="19" fill="#666666">確かめられる形に</text>
      </svg>`,
    } },
    point: 'それでも最後の砦は使い手 — 出典を確認する癖はなくならない',
    note: 'RAG・グラウンディングはE章の用語。未習クラスでは「質問のたびに関連資料を検索して渡す仕組み」と一言添える。モデル自体の改善も忘れず口頭で',
  },

  {
    id: 'F-6',
    title: '「知らない」と言えない数式',
    msg: '出力は必ず確率分布から選ばれる。「該当なし」という出口が構造に存在しません',
    body: { panel: {
      formula: 'P(次の語 | これまでの文脈) を最大化する語を、1語ずつ選び続ける',
      tex: '\\hat{x}_t = \\arg\\max_{x_t} P(x_t \\mid x_1, \\dots, x_{t-1})',
      note: '$\\mathrm{softmax}$ は全候補に必ず確率を配る。合計は常に1 — 「何も出さない」を選べない',
      split: [
        { head: '構造がもたらすもの',
          text: '未知の質問でも生成は止まらない。「もっともらしさ」最大の語が淡々と選ばれ続け、文法も口調も完璧なまま中身だけが架空になる' },
        { head: 'だから対策は構造の外側に',
          text: 'デコードの工夫だけでは消えない。根拠を渡す(RAG・検索)、出典を強制する、検証可能な形で聞く — 外側の仕組みで縛る' },
      ],
    } },
    point: '「必ず何かを出す」構造の上に、根拠で縛る仕組みを載せる',
    note: 'エンジニア向け補足: temperature=0でも学習分布自体の誤りは残る。評価設計が当て推量を促す話(OpenAI 2025)にも触れられる',
  },

  {
    id: 'F-7',
    title: '実例: それらしさは実害になる',
    msg: '形式が完璧なまま中身だけが架空になる — この気づきにくさが実害を生みます',
    body: { cards: [
      { label: '航空会社の窓口で(2024)', head: 'チャットボットが実在しない割引規定を案内',
        text: 'エア・カナダの公式チャットボットが、忌引運賃を「あとから申請しても割引可」と規定と違って案内。「ボットの発言に責任は負えない」という会社の主張は退けられ、賠償が命じられた' },
      { label: '米国の裁判で(2023)', head: '弁護士が架空の判例をそのまま提出',
        text: 'ChatGPTの回答に含まれた実在しない判例を裁判所に提出し、制裁を受けた。判例番号も引用形式も完璧で、本人は本物だと信じていた' },
    ] },
    point: '「それらしい」と「正しい」は別物 — 固有名詞・数字・出典は原典で確認',
    note: '事件名: Moffatt対エア・カナダ(カナダの小額請求裁判所、2024年2月14日判断、総額812.02カナダドル=賠償・利息・手数料込み。導入設計の教材としてはE2章で詳述)/ Mata v. Avianca, Inc., No. 1:22-cv-01461, Document 54(S.D.N.Y. 2023)。自分の現場の小噺があれば口頭で足して「自分の業務なら?」に引き寄せる',
    sources: [
      { label: 'Forbes エア・カナダ事件(2024)', url: 'https://www.forbes.com/sites/marisagarcia/2024/02/19/what-air-canada-lost-in-remarkable-lying-ai-chatbot-case/' },
      { label: '米連邦地裁 判決文書(2023)', url: 'https://law.justia.com/cases/federal/district-courts/new-york/nysdce/1:2022cv01461/575368/54/' },
      { label: 'Forbes 記事(2023)', url: 'https://www.forbes.com/sites/mollybohannon/2023/06/08/lawyer-used-chatgpt-in-court-and-cited-fake-cases-a-judge-is-considering-sanctions/' },
    ],
  },

  {
    id: 'F-8',
    title: '防ぎ方: 明日からの3つの習慣',
    msg: 'ハルシネーションはゼロにするものではなく、運用でリスクを潰すものです',
    body: { steps: [
      { head: '検証可能な形で聞く',
        text: '「出典つきで」「わからなければ わからない と答えて」と最初に指定する。逃げ道を作ってあげると当て推量が減る' },
      { head: 'ソースを出させて、原典を開く',
        text: '回答の根拠(URL・文書名)を要求し、固有名詞と数字だけは元データで確かめる。全部でなくていい、危ない型だけ' },
      { head: 'コンテクストを渡してから聞く',
        text: '関連資料を先に読ませてから質問する。記憶ではなく、手元の資料で答えさせる — これが一番効く' },
    ] },
    point: '疑ってかかるのではなく「確かめられる形」で仕事を頼む',
    note: 'AH章のTips(コンテクストファースト/ソースを出させる)と同じ動作。ここでは習慣として3つに絞って提示する',
  },

  {
    id: 'F-9',
    title: 'まとめ: 嘘つきではなく、仕組み',
    msg: '原因が仕組みだと分かれば、怖がらず・過信せずに使いこなせます',
    body: { plist: [
      'ハルシネーションは**検索ではなく再構成**という仕組みの副産物。故障ではない',
      'Excelと同じカテゴリで見ない — **確率的な道具**として期待値を設定する',
      '誤答の多くは賢さ不足ではなく**コンテクスト不足**。資料を渡せば激減する',
      '判断は**今の最上位モデル**で。昔の無料版の記憶で決めない',
      '**固有名詞・数値・出典**だけは原典で確認する習慣を持つ',
    ] },
    point: '「AIって嘘つくから使わない」— 今日で卒業する',
    note: 'クリアの目安: ハルシネーションの原因を「続き予測」と結びつけて説明でき、3つの誤解を人に説明できる',
  },
]);
