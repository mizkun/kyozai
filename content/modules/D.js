/* ============================================================
   D. 生成AIの仕組み — 2026-07 深掘り改訂版
   構成: 正体(続き予測)→ 次単語デモ → トークン(strawberry問題)
        → コンテクストウィンドウ(容量と位置バイアス)
        → 学習2段階 → 温度 → 埋め込み(意味の座標) → まとめ
   方針: 擬人化比喩は使わない(2026-07オーナー指示)。用語を直接説明する
   softmax・自己回帰の正式な数式化はTD6(生成と確率の数学)が担当。ここでは直感まで
   事実ソース: data/textbooks/D.js(2026-07改稿・全URL確認済み)
   ============================================================ */
window.DECK.defineSlides('D', [

  {
    id: 'D-1',
    title: 'LLMの正体は続き予測マシン',
    msg: '文脈を条件に次の一語の確率を計算して選ぶ — 真偽はこの計算のどこにも登場しない',
    body: { figure: { svg: `<svg viewBox="0 0 1140 430" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
  <rect x="60" y="48" width="110" height="54" rx="8"/>
  <rect x="184" y="48" width="70" height="54" rx="8"/>
  <rect x="268" y="48" width="110" height="54" rx="8"/>
  <rect x="392" y="48" width="70" height="54" rx="8"/>
</g>
<text x="115" y="82" text-anchor="middle" font-size="21" fill="#1A1A1A">今日</text>
<text x="219" y="82" text-anchor="middle" font-size="21" fill="#1A1A1A">の</text>
<text x="323" y="82" text-anchor="middle" font-size="21" fill="#1A1A1A">天気</text>
<text x="427" y="82" text-anchor="middle" font-size="21" fill="#1A1A1A">は</text>
<rect x="476" y="48" width="80" height="54" rx="8" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="7 6"/>
<text x="516" y="83" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">?</text>
<line x1="300" y1="102" x2="300" y2="158" stroke="#999999" stroke-width="3"/>
<polygon points="292,158 300,174 308,158" fill="#999999"/>
<rect x="140" y="176" width="330" height="86" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="305" y="212" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">モデル</text>
<text x="305" y="242" text-anchor="middle" font-size="19" fill="#666666">ここまでの文字列を条件に計算</text>
<line x1="470" y1="219" x2="600" y2="219" stroke="#999999" stroke-width="3"/>
<polygon points="600,211 616,219 600,227" fill="#999999"/>
<rect x="630" y="128" width="450" height="252" rx="12" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="855" y="162" text-anchor="middle" font-size="20" font-weight="bold" fill="#1A1A1A">次の一語の候補と確率</text>
<text x="700" y="205" text-anchor="end" font-size="20" fill="var(--accent)" font-weight="bold">晴れ</text>
<rect x="716" y="188" width="220" height="24" rx="4" fill="var(--accent)"/>
<text x="948" y="207" text-anchor="start" font-size="19" fill="#666666">42%</text>
<text x="700" y="252" text-anchor="end" font-size="20" fill="#1A1A1A">雨</text>
<rect x="716" y="235" width="120" height="24" rx="4" fill="#E4E4E8"/>
<text x="848" y="254" text-anchor="start" font-size="19" fill="#666666">23%</text>
<text x="700" y="299" text-anchor="end" font-size="20" fill="#1A1A1A">曇り</text>
<rect x="716" y="282" width="94" height="24" rx="4" fill="#E4E4E8"/>
<text x="822" y="301" text-anchor="start" font-size="19" fill="#666666">18%</text>
<text x="700" y="346" text-anchor="end" font-size="20" fill="#1A1A1A">雪</text>
<rect x="716" y="329" width="31" height="24" rx="4" fill="#E4E4E8"/>
<text x="759" y="348" text-anchor="start" font-size="19" fill="#666666">6%</text>
<polyline points="855,120 855,26 516,26 516,40" fill="none" stroke="#999999" stroke-width="2.5" stroke-dasharray="7 6"/>
<polygon points="508,38 516,52 524,38" fill="#999999"/>
<text x="690" y="18" text-anchor="middle" font-size="19" fill="#666666">選ばれた一語を末尾に足して、また次を予測</text>
</svg>`, svgPortrait: `<svg viewBox="0 0 520 590" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="248" y="30" text-anchor="middle" font-size="19" fill="#666666" style="stroke:#fff;stroke-width:5;paint-order:stroke;stroke-linejoin:round">選ばれた一語を末尾に足して、また次を予測</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
  <rect x="48" y="52" width="88" height="54" rx="8"/>
  <rect x="144" y="52" width="56" height="54" rx="8"/>
  <rect x="208" y="52" width="88" height="54" rx="8"/>
  <rect x="304" y="52" width="56" height="54" rx="8"/>
</g>
<text x="92" y="86" text-anchor="middle" font-size="21" fill="#1A1A1A">今日</text>
<text x="172" y="86" text-anchor="middle" font-size="21" fill="#1A1A1A">の</text>
<text x="252" y="86" text-anchor="middle" font-size="21" fill="#1A1A1A">天気</text>
<text x="332" y="86" text-anchor="middle" font-size="21" fill="#1A1A1A">は</text>
<rect x="368" y="52" width="64" height="54" rx="8" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="7 6"/>
<text x="400" y="87" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">?</text>
<line x1="240" y1="106" x2="240" y2="146" stroke="#999999" stroke-width="3"/>
<polygon points="232,144 248,144 240,160" fill="#999999"/>
<rect x="90" y="172" width="340" height="88" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="260" y="208" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">モデル</text>
<text x="260" y="238" text-anchor="middle" font-size="19" fill="#666666">ここまでの文字列を条件に計算</text>
<line x1="260" y1="260" x2="260" y2="296" stroke="#999999" stroke-width="3"/>
<polygon points="252,294 268,294 260,310" fill="#999999"/>
<rect x="30" y="318" width="460" height="248" rx="12" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="260" y="352" text-anchor="middle" font-size="20" font-weight="bold" fill="#1A1A1A">次の一語の候補と確率</text>
<text x="112" y="395" text-anchor="end" font-size="20" fill="var(--accent)" font-weight="bold">晴れ</text>
<rect x="126" y="378" width="220" height="24" rx="4" fill="var(--accent)"/>
<text x="358" y="397" text-anchor="start" font-size="19" fill="#666666">42%</text>
<text x="112" y="442" text-anchor="end" font-size="20" fill="#1A1A1A">雨</text>
<rect x="126" y="425" width="120" height="24" rx="4" fill="#E4E4E8"/>
<text x="258" y="444" text-anchor="start" font-size="19" fill="#666666">23%</text>
<text x="112" y="489" text-anchor="end" font-size="20" fill="#1A1A1A">曇り</text>
<rect x="126" y="472" width="94" height="24" rx="4" fill="#E4E4E8"/>
<text x="232" y="491" text-anchor="start" font-size="19" fill="#666666">18%</text>
<text x="112" y="536" text-anchor="end" font-size="20" fill="#1A1A1A">雪</text>
<rect x="126" y="519" width="31" height="24" rx="4" fill="#E4E4E8"/>
<text x="169" y="538" text-anchor="start" font-size="19" fill="#666666">6%</text>
<polyline points="490,390 508,390 508,79 450,79" fill="none" stroke="#999999" stroke-width="2.5" stroke-dasharray="7 6"/>
<polygon points="450,71 434,79 450,87" fill="#999999"/>
</svg>` } },
    point: '会話に見えて、中身は「続きの予測」の繰り返し',
    note: '核となる比喩。B章「教える vs 学ぶ」の延長線。この見方の学術的な固有名詞が2021年発表の論文「On the Dangers of Stochastic Parrots」(ベンダー、ゲブルーら) — LLMは意味を理解せず統計パターンを反復する「確率的オウム」だという主張で、Googleが撤回を求め著者のゲブルーらが解雇される騒動になった。反対側には「例を数個見せるだけで未知の仕事をこなすのは単なる反復では説明しにくい」というGPT-3論文(2020)側の立場があり、「理解」の定義が違うまま今も並走中。実害の実例は2023年のMata対Avianca事件 — AIが作った架空判例を法廷に提出した弁護士に制裁金5,000ドル。もっともらしさと正しさは別物、という含意はF章で本格回収する',
    sources: [
      { label: 'Stochastic Parrots論文と騒動', url: 'https://en.wikipedia.org/wiki/Stochastic_parrot' },
      { label: 'Mata v. Avianca事件(2023)', url: 'https://en.wikipedia.org/wiki/Mata_v._Avianca,_Inc.' },
    ],
  },

  {
    id: 'D-2',
    title: '「今日の天気は」の次を予測する',
    msg: '候補全部に確率を配る「確率分布」を作り、そこから1語だけを毎回選び出す',
    body: { figure: { kind: 'bars',
      items: [
        { label: '晴れです', value: 42, disp: '42%' },
        { label: '雨でしょう', value: 23, disp: '23%' },
        { label: '曇りです', value: 18, disp: '18%' },
        { label: '変わりやすいです', value: 11, disp: '11%' },
        { label: '雪です', value: 6, disp: '6%' },
      ],
    } },
    point: '一番確率が高い一語を選び、それをまた次の入力に足す',
    note: '数値は例示(実際のモデルの出力ではない)。大事な一言: AIは天気を調べて答えているのではなく、学習した文章の中で「今日の天気は」の後に来やすかった言葉を真似ているだけ。生成は確率分布からのくじ引きなので、同じ質問に毎回すこし違う答えが返るのは故障ではなく仕様 — くじの偏り具合を変えるつまみが温度(D-6)。この「選んでは足す」の繰り返しが自己回帰生成で、数式としての正式な扱いはTD6(生成と確率の数学)で開く',
  },

  {
    id: 'D-3',
    title: 'トークン — AIは文字を読んでいない',
    msg: 'トークンは料金と入力上限の単位 — 実測で日本語は英語の2〜4倍かさむ',
    body: { figure: { svg: `<svg viewBox="0 0 1140 440" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="60" y="48" text-anchor="start" font-size="20" font-weight="bold" fill="#1A1A1A">strawberry のスペルは、モデルには見えない</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
  <rect x="60" y="66" width="150" height="56" rx="8"/>
  <rect x="218" y="66" width="150" height="56" rx="8"/>
</g>
<text x="135" y="102" text-anchor="middle" font-size="21" fill="#1A1A1A">straw</text>
<text x="293" y="102" text-anchor="middle" font-size="21" fill="#1A1A1A">berry</text>
<text x="400" y="102" text-anchor="start" font-size="19" fill="#666666">← 2つの塊で届く。「rは何個?」に誤答が続出(2024年)</text>
<line x1="60" y1="160" x2="1080" y2="160" stroke="#E4E4E8" stroke-width="2"/>
<text x="60" y="200" text-anchor="start" font-size="20" font-weight="bold" fill="#1A1A1A">同じ内容でも、日本語は細かく割られる</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
  <rect x="60" y="222" width="90 " height="50" rx="6"/><rect x="158" y="222" width="60" height="50" rx="6"/><rect x="226" y="222" width="90" height="50" rx="6"/><rect x="324" y="222" width="60" height="50" rx="6"/><rect x="392" y="222" width="90" height="50" rx="6"/><rect x="490" y="222" width="90" height="50" rx="6"/>
</g>
<text x="105" y="254" text-anchor="middle" font-size="19" fill="#1A1A1A">見積</text>
<text x="188" y="254" text-anchor="middle" font-size="19" fill="#1A1A1A">もり</text>
<text x="271" y="254" text-anchor="middle" font-size="19" fill="#1A1A1A">を送</text>
<text x="354" y="254" text-anchor="middle" font-size="19" fill="#1A1A1A">って</text>
<text x="437" y="254" text-anchor="middle" font-size="19" fill="#1A1A1A">くだ</text>
<text x="535" y="254" text-anchor="middle" font-size="19" fill="#1A1A1A">さい</text>
<text x="640" y="254" text-anchor="start" font-size="19" fill="#666666">日本語: 6トークン</text>
<g fill="#FFFFFF" stroke="var(--accent)" stroke-width="2">
  <rect x="60" y="296" width="150" height="50" rx="6"/><rect x="218" y="296" width="120" height="50" rx="6"/><rect x="346" y="296" width="140" height="50" rx="6"/>
</g>
<text x="135" y="328" text-anchor="middle" font-size="19" fill="#1A1A1A">Please</text>
<text x="278" y="328" text-anchor="middle" font-size="19" fill="#1A1A1A">send</text>
<text x="416" y="328" text-anchor="middle" font-size="19" fill="#1A1A1A">a quote</text>
<text x="640" y="328" text-anchor="start" font-size="19" fill="var(--accent)">英語: 3トークン — 約半分</text>
<text x="60" y="404" text-anchor="start" font-size="19" fill="#999999">料金も入力の上限も「トークン数」で数える — 日本語は英語の2〜4倍消費する実測がある</text>
</svg>`, svgPortrait: `<svg viewBox="0 0 520 552" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="24" y="42" text-anchor="start" font-size="20" font-weight="bold" fill="#1A1A1A">strawberry のスペルは、モデルには見えない</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
  <rect x="24" y="60" width="140" height="56" rx="8"/>
  <rect x="172" y="60" width="140" height="56" rx="8"/>
</g>
<text x="94" y="96" text-anchor="middle" font-size="21" fill="#1A1A1A">straw</text>
<text x="242" y="96" text-anchor="middle" font-size="21" fill="#1A1A1A">berry</text>
<text x="24" y="150" text-anchor="start" font-size="19" fill="#666666">2つの塊で届く。「rは何個?」に</text>
<text x="24" y="177" text-anchor="start" font-size="19" fill="#666666">誤答が続出(2024年)</text>
<line x1="24" y1="204" x2="496" y2="204" stroke="#E4E4E8" stroke-width="2"/>
<text x="24" y="246" text-anchor="start" font-size="20" font-weight="bold" fill="#1A1A1A">同じ内容でも、日本語は細かく割られる</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
  <rect x="24" y="264" width="72" height="50" rx="6"/><rect x="102" y="264" width="72" height="50" rx="6"/><rect x="180" y="264" width="72" height="50" rx="6"/><rect x="258" y="264" width="72" height="50" rx="6"/><rect x="336" y="264" width="72" height="50" rx="6"/><rect x="414" y="264" width="72" height="50" rx="6"/>
</g>
<text x="60" y="296" text-anchor="middle" font-size="19" fill="#1A1A1A">見積</text>
<text x="138" y="296" text-anchor="middle" font-size="19" fill="#1A1A1A">もり</text>
<text x="216" y="296" text-anchor="middle" font-size="19" fill="#1A1A1A">を送</text>
<text x="294" y="296" text-anchor="middle" font-size="19" fill="#1A1A1A">って</text>
<text x="372" y="296" text-anchor="middle" font-size="19" fill="#1A1A1A">くだ</text>
<text x="450" y="296" text-anchor="middle" font-size="19" fill="#1A1A1A">さい</text>
<text x="24" y="348" text-anchor="start" font-size="19" fill="#666666">日本語: 6トークン</text>
<g fill="#FFFFFF" stroke="var(--accent)" stroke-width="2">
  <rect x="24" y="372" width="130" height="50" rx="6"/><rect x="162" y="372" width="100" height="50" rx="6"/><rect x="270" y="372" width="130" height="50" rx="6"/>
</g>
<text x="89" y="404" text-anchor="middle" font-size="19" fill="#1A1A1A">Please</text>
<text x="212" y="404" text-anchor="middle" font-size="19" fill="#1A1A1A">send</text>
<text x="335" y="404" text-anchor="middle" font-size="19" fill="#1A1A1A">a quote</text>
<text x="24" y="456" text-anchor="start" font-size="19" fill="var(--accent)">英語: 3トークン — 約半分</text>
<text x="24" y="502" text-anchor="start" font-size="19" fill="#999999">料金も入力の上限も「トークン数」で数える</text>
<text x="24" y="529" text-anchor="start" font-size="19" fill="#999999">— 日本語は英語の2〜4倍消費する実測がある</text>
</svg>` } },
    point: '料金も上限もトークン数 — 文字単位の仕事は苦手と心得る',
    note: 'strawberry問題は2024年に話題化。OpenAIの推論モデルの開発コード名「Strawberry」は、この問題を解けるようになったことにちなむ内輪ネタとされる。実物を見せたければOpenAIが公開するtiktoken(オープンソース)で任意の文章のトークン数を数えられる。文字が見えない帰結として「ちょうど100字で」「逆さ読み」「しりとり」は構造的に苦手 — 字数は「約」で頼み、厳密なカウントは機械か人間の分担にする。E2の用語カード「トークン」と対応し、次のD-4(コンテクストウィンドウ)の容量の単位として回収する',
    sources: [
      { label: 'strawberryのR問題の解説', url: 'https://hackernoon.com/why-cant-ai-count-the-number-of-rs-in-the-word-strawberry' },
      { label: '日本語/英語のトークン数実測', url: 'https://aikoukoku.jp/basic/token/' },
      { label: 'Sennrich他 2015(BPEのNLP転用)', url: 'https://arxiv.org/abs/1508.07909' },
    ],
  },

  {
    id: 'D-4',
    asOf: '2026-07',
    title: 'コンテクストウィンドウとは',
    msg: '枠は100万トークン規模へ拡大 — それでも真ん中の資料は見落とされやすい',
    body: { figure: {
      svg: `<svg viewBox="0 0 1140 330" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="20" y="36" width="700" height="234" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="370" y="74" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">コンテクストウィンドウ = AIに見えている範囲</text>
        <g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
          <rect x="45" y="94" width="320" height="60" rx="8"/>
          <rect x="385" y="94" width="315" height="60" rx="8"/>
          <rect x="45" y="164" width="320" height="60" rx="8"/>
          <rect x="385" y="164" width="315" height="60" rx="8"/>
        </g>
        <text x="205" y="131" text-anchor="middle" font-size="20" fill="#1A1A1A">最初の指示(役割・ルール)</text>
        <text x="542" y="131" text-anchor="middle" font-size="20" fill="#1A1A1A">これまでの会話</text>
        <text x="205" y="201" text-anchor="middle" font-size="20" fill="#1A1A1A">渡した資料・データ</text>
        <text x="542" y="201" text-anchor="middle" font-size="20" fill="#1A1A1A">AIの回答・考えごと</text>
        <rect x="45" y="240" width="655" height="12" rx="6" fill="#E4E4E8"/>
        <rect x="45" y="240" width="430" height="12" rx="6" fill="var(--accent)"/>
        <text x="370" y="298" text-anchor="middle" font-size="19" fill="#666666">広さの単位はトークン(2026年の主要モデルは100万)</text>
        <g fill="#EFEFF2" stroke="#D8DAE0" stroke-width="2">
          <rect x="790" y="94" width="310" height="60" rx="8"/>
          <rect x="790" y="164" width="310" height="60" rx="8"/>
        </g>
        <text x="945" y="131" text-anchor="middle" font-size="20" fill="#999999">渡していない資料</text>
        <text x="945" y="201" text-anchor="middle" font-size="20" fill="#999999">あふれて消えた古い会話</text>
        <text x="945" y="298" text-anchor="middle" font-size="19" fill="#999999">枠の外 = 見えない(無いのと同じ)</text>
        <g>
          <line x1="704" y1="194" x2="770" y2="194" stroke="#999999" stroke-width="2.5" stroke-dasharray="7 6"/>
          <polygon points="770,186 786,194 770,202" fill="#999999"/>
          <text x="920" y="60" text-anchor="middle" font-size="19" fill="#666666">一杯になると、古いものから枠の外へ</text>
        </g>
      </svg>`,
      svgPortrait: `<svg viewBox="0 0 520 720" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
        <rect x="20" y="24" width="480" height="424" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
        <text x="260" y="62" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">コンテクストウィンドウ</text>
        <text x="260" y="90" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">= AIに見えている範囲</text>
        <g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2">
          <rect x="44" y="110" width="432" height="52" rx="8"/>
          <rect x="44" y="172" width="432" height="52" rx="8"/>
          <rect x="44" y="234" width="432" height="52" rx="8"/>
          <rect x="44" y="296" width="432" height="52" rx="8"/>
        </g>
        <text x="260" y="143" text-anchor="middle" font-size="20" fill="#1A1A1A">最初の指示(役割・ルール)</text>
        <text x="260" y="205" text-anchor="middle" font-size="20" fill="#1A1A1A">これまでの会話</text>
        <text x="260" y="267" text-anchor="middle" font-size="20" fill="#1A1A1A">渡した資料・データ</text>
        <text x="260" y="329" text-anchor="middle" font-size="20" fill="#1A1A1A">AIの回答・考えごと</text>
        <rect x="44" y="366" width="432" height="12" rx="6" fill="#E4E4E8"/>
        <rect x="44" y="366" width="284" height="12" rx="6" fill="var(--accent)"/>
        <text x="260" y="410" text-anchor="middle" font-size="19" fill="#666666">広さの単位はトークン</text>
        <text x="260" y="436" text-anchor="middle" font-size="19" fill="#666666">(2026年の主要モデルは100万)</text>
        <line x1="260" y1="452" x2="260" y2="486" stroke="#999999" stroke-width="2.5" stroke-dasharray="7 6"/>
        <polygon points="252,484 268,484 260,500" fill="#999999"/>
        <text x="260" y="526" text-anchor="middle" font-size="19" fill="#666666">一杯になると、古いものから枠の外へ</text>
        <g fill="#EFEFF2" stroke="#D8DAE0" stroke-width="2">
          <rect x="44" y="546" width="432" height="52" rx="8"/>
          <rect x="44" y="610" width="432" height="52" rx="8"/>
        </g>
        <text x="260" y="579" text-anchor="middle" font-size="20" fill="#999999">渡していない資料</text>
        <text x="260" y="643" text-anchor="middle" font-size="20" fill="#999999">あふれて消えた古い会話</text>
        <text x="260" y="696" text-anchor="middle" font-size="19" fill="#999999">枠の外 = 見えない(無いのと同じ)</text>
      </svg>`,
    } },
    point: '渡していない情報は、AIにとって存在しないのと同じ',
    note: 'このユニット最重要の1枚(F-3・M章のコンテクスト論の土台)。拡大の速度を日付で語れる: 2023年3月のGPT-4は8千トークン → 同年11月のGPT-4 Turboで12万8千(OpenAI曰く「本300ページ分」) → 2025年4月のGPT-4.1で100万、2年で約125倍。2026年7月時点は主要3社とも100万規模(書籍10冊分)。ただしスタンフォードのリウらの研究「Lost in the Middle」(2023)は、必要な情報が文脈の中間にあると正答率が15〜25ポイント落ちるU字カーブを実証 — 枠に入っている=読めている、ではない。実務のコツは2つ: 大事な指示・資料は最初か最後に置く/会話が長くなってAIが約束を忘れ始めたら、大事な指示だけ持って新しい会話を仕切り直す',
    sources: [
      { label: 'Liu他「Lost in the Middle」(2023)', url: 'https://arxiv.org/abs/2307.03172' },
      { label: 'OpenAI GPT-4.1発表(2025-04)', url: 'https://openai.com/index/gpt-4-1/' },
      { label: 'Anthropic コンテクストウィンドウ解説', url: 'https://platform.claude.com/docs/en/build-with-claude/context-windows' },
    ],
  },

  {
    id: 'D-5',
    title: '学習は2段階に分かれている',
    msg: '大量の文章を読む事前学習と、人の手本と採点で仕上げるポストトレーニング',
    body: { figure: { svg: `<svg viewBox="0 0 1140 430" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<rect x="70" y="70" width="420" height="260" rx="14" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="280" y="120" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">事前学習</text>
<text x="280" y="156" text-anchor="middle" font-size="19" fill="#666666">ネット規模の文章で続き予測を練習</text>
<text x="280" y="184" text-anchor="middle" font-size="19" fill="#666666">GPT-3は1,750億パラメータ(2020)</text>
<text x="280" y="296" text-anchor="middle" font-size="19" fill="#999999">数ヶ月・巨額の計算 — 知識の量はここで決まる</text>
<line x1="490" y1="200" x2="580" y2="200" stroke="#999999" stroke-width="3"/>
<polygon points="580,192 596,200 580,208" fill="#999999"/>
<rect x="610" y="110" width="300" height="180" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="760" y="152" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">ポストトレーニング</text>
<text x="760" y="186" text-anchor="middle" font-size="19" fill="#666666">人の手本と採点で</text>
<text x="760" y="212" text-anchor="middle" font-size="19" fill="#666666">受け答えを調整</text>
<text x="760" y="246" text-anchor="middle" font-size="19" fill="var(--accent)">13億でも素の1,750億</text>
<text x="760" y="272" text-anchor="middle" font-size="19" fill="var(--accent)">より好まれた</text>
<line x1="910" y1="200" x2="960" y2="200" stroke="var(--accent)" stroke-width="3"/>
<polygon points="960,192 976,200 960,208" fill="var(--accent)"/>
<rect x="986" y="168" width="120" height="64" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="1046" y="207" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">ChatGPT</text>
<text x="880" y="352" text-anchor="middle" font-size="19" fill="#999999">規模で知識を作り、教育で人に合わせる — 2段階で完成する</text>
</svg>`, svgPortrait: `<svg viewBox="0 0 520 656" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<rect x="40" y="24" width="440" height="192" rx="14" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="260" y="66" text-anchor="middle" font-size="21" font-weight="bold" fill="#1A1A1A">事前学習</text>
<text x="260" y="102" text-anchor="middle" font-size="19" fill="#666666">ネット規模の文章で続き予測を練習</text>
<text x="260" y="130" text-anchor="middle" font-size="19" fill="#666666">GPT-3は1,750億パラメータ(2020)</text>
<text x="260" y="182" text-anchor="middle" font-size="19" fill="#999999">数ヶ月・巨額の計算 — 知識の量はここで決まる</text>
<line x1="260" y1="222" x2="260" y2="256" stroke="#999999" stroke-width="3"/>
<polygon points="252,254 268,254 260,270" fill="#999999"/>
<rect x="40" y="286" width="440" height="152" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="260" y="328" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">ポストトレーニング</text>
<text x="260" y="362" text-anchor="middle" font-size="19" fill="#666666">人の手本と採点で受け答えを調整</text>
<text x="260" y="408" text-anchor="middle" font-size="19" fill="var(--accent)">13億でも素の1,750億より好まれた</text>
<line x1="260" y1="444" x2="260" y2="478" stroke="var(--accent)" stroke-width="3"/>
<polygon points="252,476 268,476 260,492" fill="var(--accent)"/>
<rect x="170" y="508" width="180" height="64" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="260" y="547" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">ChatGPT</text>
<text x="260" y="608" text-anchor="middle" font-size="19" fill="#999999">規模で知識を作り、教育で人に合わせる</text>
<text x="260" y="636" text-anchor="middle" font-size="19" fill="#999999">— 2段階で完成する</text>
</svg>` } },
    point: 'ChatGPTはこの仕上げの産物 — 公開5日で100万人が使った',
    note: '「教育が規模に勝った」と語ると刺さる。出典は2022年3月のInstructGPT論文(OpenAIのオウヤンら): 人の手本をまねる教師あり微調整 → 出力の良し悪しの採点から報酬モデルを学習 → 強化学習(PPO)で仕上げ、の3段階。人間評価で13億パラメータ版が135倍の1,750億のGPT-3を上回った。この手法を土台に2022年11月30日、ChatGPTが公開され5日で100万ユーザーに到達。RLHFの詳細はT章(学習の裏側)で扱うので、ここでは「2段階に分かれている」の理解で十分。モデルごとの性格(口調・断り方・安全側への倒し方)は知識量でなくポストトレーニングの設計差 — 「育ちが違う」と添えるとモデル選びの目が変わる',
    sources: [
      { label: 'Ouyang他 2022(InstructGPT)', url: 'https://arxiv.org/abs/2203.02155' },
      { label: 'ChatGPT公開(2022-11-30)', url: 'https://www.history.com/this-day-in-history/november-30/chatgpt-released-openai' },
    ],
  },

  {
    id: 'D-6',
    title: '「温度」が答えのゆらぎを決める',
    msg: '数値ひとつで、手堅い答えから独創的な答えまで調整できる',
    body: { figure: { kind: 'axis',
      left: '低い(手堅い)',
      right: '高い(独創的)',
      items: [
        { label: '契約書チェックなど', pos: 15 },
        { label: '普段の下書き作成', pos: 50, accent: true },
        { label: 'アイデア出し・ブレスト', pos: 85 },
      ],
    } },
    point: '正確性が要る作業ほど低く、発想がほしい作業ほど高く',
    note: '温度(temperature)は確率分布の尖り具合のつまみ。仕組みはスコアをTで割ってからsoftmaxで確率化するだけ(式はTD6で扱う)。「温度」は比喩ではなく物理学のボルツマン分布の温度パラメータの直輸入 — 温度が高いほど粒子が高エネルギー状態にも分布するのと同型。チャット画面には出てこないが、APIの利用や社内ツール開発では自分で設定でき、要約・抽出は低温、企画・ブレストは高温が定石。「0にすれば完全に決定的」ではない点はF-2で既出。デコード全般はU章(推論時の技術)で深掘りする',
  },

  {
    id: 'D-7',
    title: '言葉の意味を座標で表す',
    msg: '似た意味の言葉ほど、座標空間の中で近い場所に置かれる',
    body: { panel: {
      formula: 'king − man + woman ≈ queen',
      tex: '\\text{king} - \\text{man} + \\text{woman} \\approx \\text{queen}',
      note: '言葉の意味を「方向」として足し算・引き算できる',
      split: [
        { head: '座標に変換する(embedding)', text: 'すべての言葉を、意味が近いものほど近くに並ぶ多次元の座標に変換しておく。2013年のword2vecが最初期に実証した' },
        { head: '意味の計算ができる', text: '「王 − 男 + 女」を座標のまま計算すると、「女王」に近い場所にたどり着く' },
      ],
    } },
    point: '似ている言葉は近くに、逆の意味は逆方向に並ぶ',
    note: '出典は2013年、Googleのミコロフらのword2vec論文。有名な等式には種があり、実は計算結果の最近傍は入力語を除外しないと「king」自身になる — 「教科書のきれいな例は約束事の上に成り立っている」という小話として使える。それでも意味の近さ・方向をベクトルで扱えるという発見は本物で、ベクトル検索・RAG(E2用語)はこの座標空間の応用。現在のLLMも入力トークンをまず埋め込みベクトルに変換するところから処理を始める。実際は数百〜数千次元(図は説明用の簡略化)と一言添える',
    sources: [
      { label: 'Mikolov他 2013(word2vec)', url: 'https://arxiv.org/abs/1301.3781' },
      { label: 'king−man+woman演算の限界', url: 'https://medium.com/plotly/understanding-word-embedding-arithmetic-why-theres-no-single-answer-to-king-man-woman-cd2760e2cb7f' },
    ],
  },

  {
    id: 'D-8',
    title: 'まとめ: 続き予測という仕組み',
    msg: '仕組みが分かれば、AIの得意・不得意も見えてくる',
    body: { plist: [
      'LLMの正体は**続きを予測する機械** — もっともらしさと正しさは別物',
      '文章は**トークン**の塊で刻まれる — 綴りは見えず、日本語はかさむ',
      '**コンテクストウィンドウ**の外は見えない — 渡していない資料は存在しないのと同じ',
      '学習は**事前学習→ポストトレーニング** — 性格は仕上げで決まる',
      '生成は**確率分布から1語ずつ選ぶ**繰り返し(自己回帰)',
    ] },
    point: '「なぜそうなるか」が分かれば、AIと上手に付き合える',
    note: 'クリアの目安: 「続き予測」「トークン」「コンテクストウィンドウ」の3つを、実例(弁護士の架空判例・strawberryのr・真ん中の見落とし)とセットで人に説明できること。仕組みから性質を導く型 — 幻覚は真偽項の不在、文字の失敗はトークン化、忘却は枠の上限、性格はポストトレーニング、ゆらぎは温度。この後のF章(ハルシネーション)・E章(用語)へ接続する',
  },
]);
