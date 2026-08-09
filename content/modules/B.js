/* ============================================================
   B. AIとは何か
   構成: 教える/学ぶの対比 → 具体例 → 包含関係(入れ子SVG) →
         道具の使い分け → 決定的/確率的(Excel問い) → まとめ
   方針: 擬人化比喩は使わない(2026-07オーナー指示)。用語と実例で直接説明する
   ============================================================ */
window.DECK.defineSlides('B', [

  {
    id: 'B-1',
    title: 'プログラムとAI、覚え方の違い',
    msg: '手順(ルール)を書き込むのが従来型、データから重みを学習するのがAIです',
    body: { figure: { svg: `<svg viewBox="0 0 1140 440" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="290" y="46" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent2)">従来型プログラム — 教える</text>
<rect x="120" y="70" width="340" height="170" rx="10" fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2"/>
<text x="150" y="106" text-anchor="start" font-size="19" fill="#666666">ルール1: 「当選」を含めば迷惑</text>
<text x="150" y="142" text-anchor="start" font-size="19" fill="#666666">ルール2: 「今すぐ」を含めば迷惑</text>
<text x="150" y="178" text-anchor="start" font-size="19" fill="#666666">ルール3: 送信元が不明なら迷惑</text>
<text x="150" y="214" text-anchor="start" font-size="19" fill="#999999">…人間が1行ずつ書き足す</text>
<line x1="290" y1="240" x2="290" y2="284" stroke="var(--accent2)" stroke-width="3"/>
<polygon points="282,284 290,300 298,284" fill="var(--accent2)"/>
<rect x="120" y="304" width="340" height="76" rx="10" fill="#FFFFFF" stroke="var(--accent2)" stroke-width="2.5"/>
<text x="290" y="336" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent2)">書いたルール通りに判定</text>
<text x="290" y="364" text-anchor="middle" font-size="19" fill="#666666">書いていないことはできない</text>
<text x="850" y="46" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">機械学習 — 学ぶ</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="1.5">
  <rect x="690" y="72" width="70" height="34" rx="4"/><rect x="770" y="72" width="70" height="34" rx="4"/><rect x="850" y="72" width="70" height="34" rx="4"/><rect x="930" y="72" width="70" height="34" rx="4"/>
  <rect x="690" y="114" width="70" height="34" rx="4"/><rect x="770" y="114" width="70" height="34" rx="4"/><rect x="850" y="114" width="70" height="34" rx="4"/><rect x="930" y="114" width="70" height="34" rx="4"/>
  <rect x="690" y="156" width="70" height="34" rx="4"/><rect x="770" y="156" width="70" height="34" rx="4"/><rect x="850" y="156" width="70" height="34" rx="4"/><rect x="930" y="156" width="70" height="34" rx="4"/>
</g>
<text x="845" y="216" text-anchor="middle" font-size="19" fill="#999999">正解つきの実例データを大量に見せる</text>
<line x1="845" y1="232" x2="845" y2="284" stroke="var(--accent)" stroke-width="3"/>
<polygon points="837,284 845,300 853,284" fill="var(--accent)"/>
<rect x="680" y="304" width="340" height="112" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="850" y="334" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">判断基準(重み)を自分で獲得</text>
<rect x="720" y="352" width="260" height="10" rx="5" fill="#E4E4E8"/><rect x="720" y="352" width="190" height="10" rx="5" fill="var(--accent)"/>
<rect x="720" y="372" width="260" height="10" rx="5" fill="#E4E4E8"/><rect x="720" y="372" width="80" height="10" rx="5" fill="var(--accent)"/>
<rect x="720" y="392" width="260" height="10" rx="5" fill="#E4E4E8"/><rect x="720" y="392" width="230" height="10" rx="5" fill="var(--accent)"/>
</svg>`, svgPortrait: `<svg viewBox="0 0 520 800" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="260" y="38" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent2)">従来型プログラム — 教える</text>
<rect x="30" y="56" width="460" height="160" rx="10" fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2"/>
<text x="56" y="92" text-anchor="start" font-size="19" fill="#666666">ルール1: 「当選」を含めば迷惑</text>
<text x="56" y="124" text-anchor="start" font-size="19" fill="#666666">ルール2: 「今すぐ」を含めば迷惑</text>
<text x="56" y="156" text-anchor="start" font-size="19" fill="#666666">ルール3: 送信元が不明なら迷惑</text>
<text x="56" y="188" text-anchor="start" font-size="19" fill="#999999">…人間が1行ずつ書き足す</text>
<line x1="260" y1="222" x2="260" y2="252" stroke="var(--accent2)" stroke-width="3"/>
<polygon points="252,252 260,268 268,252" fill="var(--accent2)"/>
<rect x="30" y="272" width="460" height="80" rx="10" fill="#FFFFFF" stroke="var(--accent2)" stroke-width="2.5"/>
<text x="260" y="304" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent2)">書いたルール通りに判定</text>
<text x="260" y="333" text-anchor="middle" font-size="19" fill="#666666">書いていないことはできない</text>
<line x1="40" y1="382" x2="480" y2="382" stroke="#E4E4E8" stroke-width="2"/>
<text x="260" y="424" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">機械学習 — 学ぶ</text>
<g fill="#F6F6F8" stroke="#D8DAE0" stroke-width="1.5">
  <rect x="36" y="442" width="100" height="34" rx="4"/><rect x="152" y="442" width="100" height="34" rx="4"/><rect x="268" y="442" width="100" height="34" rx="4"/><rect x="384" y="442" width="100" height="34" rx="4"/>
  <rect x="36" y="484" width="100" height="34" rx="4"/><rect x="152" y="484" width="100" height="34" rx="4"/><rect x="268" y="484" width="100" height="34" rx="4"/><rect x="384" y="484" width="100" height="34" rx="4"/>
  <rect x="36" y="526" width="100" height="34" rx="4"/><rect x="152" y="526" width="100" height="34" rx="4"/><rect x="268" y="526" width="100" height="34" rx="4"/><rect x="384" y="526" width="100" height="34" rx="4"/>
</g>
<text x="260" y="590" text-anchor="middle" font-size="19" fill="#999999">正解つきの実例データを大量に見せる</text>
<line x1="260" y1="606" x2="260" y2="634" stroke="var(--accent)" stroke-width="3"/>
<polygon points="252,634 260,650 268,634" fill="var(--accent)"/>
<rect x="30" y="654" width="460" height="116" rx="10" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="260" y="686" text-anchor="middle" font-size="20" font-weight="bold" fill="var(--accent)">判断基準(重み)を自分で獲得</text>
<rect x="80" y="706" width="360" height="10" rx="5" fill="#E4E4E8"/><rect x="80" y="706" width="263" height="10" rx="5" fill="var(--accent)"/>
<rect x="80" y="726" width="360" height="10" rx="5" fill="#E4E4E8"/><rect x="80" y="726" width="111" height="10" rx="5" fill="var(--accent)"/>
<rect x="80" y="746" width="360" height="10" rx="5" fill="#E4E4E8"/><rect x="80" y="746" width="318" height="10" rx="5" fill="var(--accent)"/>
</svg>` } },
    point: '同じ「賢さ」でも、覚え方が違えば得意不得意も変わる',
    note: 'プログラミング=ルールを書く、機械学習=データから基準を獲得する、の対比。次で具体例(迷惑メール/猫画像)、後半でExcelとの対比(F章ハルシネーションへの伏線)',
  },

  {
    id: 'B-2',
    title: '身近な例で見る、覚え方の違い',
    msg: 'ルールを書くか、データを見せるか。作り方からして別物です',
    body: { cards: [
      { label: '教えるプログラム', head: '迷惑メールを弾くルール',
        text: '「当選」「今すぐ」を含む件名は迷惑メール、と人間がひとつずつ条件を書く' },
      { label: '学ぶAI', head: '写真から猫を見分けるAI',
        text: '大量の猫の写真を見せると、人間が教えなくても共通する特徴を自分で見つける' },
    ] },
    point: 'ルールは書ける範囲だけ、学習は書けない範囲まで届く',
    note: 'ルールベースの古典例(スパムフィルタ)と機械学習の古典例(画像認識)。実在の定番例だけで比喩なしに通す',
  },

  {
    id: 'B-3',
    title: '「学ぶAI」にも段階がある',
    msg: 'AIの中に機械学習、その中に深層学習、いちばん内側に生成AIがあります',
    body: { figure: { svg: `<svg viewBox="0 0 1140 500" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<rect x="90" y="22" width="960" height="446" rx="14" fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2"/>
<rect x="170" y="98" width="800" height="340" rx="12" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<rect x="250" y="174" width="640" height="234" rx="12" fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2"/>
<rect x="330" y="250" width="480" height="128" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<text x="570" y="66" text-anchor="middle" stroke="#FFFFFF" stroke-width="6" paint-order="stroke" stroke-linejoin="round"><tspan font-size="21" font-weight="bold" fill="#1A1A1A">AI全体</tspan><tspan font-size="19" fill="#666666">  ルールベースの手法も含む知的処理の総称</tspan></text>
<text x="570" y="142" text-anchor="middle" stroke="#FFFFFF" stroke-width="6" paint-order="stroke" stroke-linejoin="round"><tspan font-size="21" font-weight="bold" fill="#1A1A1A">機械学習</tspan><tspan font-size="19" fill="#666666">  データから統計的な規則性を自動抽出</tspan></text>
<text x="570" y="218" text-anchor="middle" stroke="#FFFFFF" stroke-width="6" paint-order="stroke" stroke-linejoin="round"><tspan font-size="21" font-weight="bold" fill="#1A1A1A">深層学習</tspan><tspan font-size="19" fill="#666666">  多層のニューラルネットで特徴を自動抽出</tspan></text>
<text x="570" y="296" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">生成AI</text>
<text x="570" y="330" text-anchor="middle" font-size="19" fill="#666666">テキストや画像を生成するモデル</text>
<text x="570" y="358" text-anchor="middle" font-size="19" fill="#666666">いちばん内側で、いちばん新しい</text>
</svg>`, svgPortrait: `<svg viewBox="0 0 520 456" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<rect x="10" y="10" width="500" height="436" rx="14" fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2"/>
<rect x="38" y="92" width="444" height="334" rx="12" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<rect x="66" y="174" width="388" height="232" rx="12" fill="#FFFFFF" stroke="#D8DAE0" stroke-width="2"/>
<rect x="94" y="256" width="332" height="130" rx="12" fill="#FFFFFF" stroke="var(--accent)" stroke-width="2.5"/>
<g text-anchor="middle" stroke="#FFFFFF" stroke-width="5" paint-order="stroke" stroke-linejoin="round">
<text x="260" y="44" font-size="21" font-weight="bold" fill="#1A1A1A">AI全体</text>
<text x="260" y="72" font-size="19" fill="#666666">ルールベースの手法も含む知的処理の総称</text>
<text x="260" y="126" font-size="21" font-weight="bold" fill="#1A1A1A">機械学習</text>
<text x="260" y="154" font-size="19" fill="#666666">データから統計的な規則性を自動抽出</text>
<text x="260" y="208" font-size="21" font-weight="bold" fill="#1A1A1A">深層学習</text>
<text x="260" y="236" font-size="19" fill="#666666">多層のニューラルネットで特徴を自動抽出</text>
</g>
<text x="260" y="296" text-anchor="middle" font-size="22" font-weight="bold" fill="var(--accent)">生成AI</text>
<text x="260" y="328" text-anchor="middle" font-size="19" fill="#666666">テキストや画像を生成するモデル</text>
<text x="260" y="356" text-anchor="middle" font-size="19" fill="#666666">いちばん内側で、いちばん新しい</text>
</svg>` } },
    point: '「生成AI」は数ある学び方の中でも、いちばん新しく、いま急速に広まっている技術',
    note: '包含関係。層が薄いほど範囲が狭く新しい技術。C章(技術史)の年表と対応、詳しい歴史はそちらで',
  },

  {
    id: 'B-4',
    title: '得意分野で使い分ける道具',
    msg: '計算や集計は今のプログラム、判断や生成が要る仕事はAIが向いています',
    body: { cards: [
      { label: '決定的な仕事', head: '計算・集計・在庫管理',
        text: '答えが1つに決まる仕事は、今までのプログラムのほうが速くて安定している' },
      { label: '曖昧さがある仕事', head: '分類・要約・文章生成',
        text: '正解が1つに決まらない仕事は、学習したAIのほうが柔軟に対応できる' },
    ] },
    point: 'AIは置き換える道具ではなく、得意な仕事を持ち寄る道具',
    note: 'H章(AXの考え方)への布石。「なんでもAIに任せる」ではなく適材適所という論点をここで一度提示しておく',
  },

  {
    id: 'B-5',
    title: 'Excelと生成AI、何が違うのか',
    msg: 'Excelは決まった手順で動き、AIは確率から選んで答える。仕組みそのものが違います',
    body: { figure: { svg: `<svg viewBox="0 0 1140 430" width="1136" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="290" y="50" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent2)">Excel — 決定的</text>
<rect x="80" y="80" width="180" height="56" rx="8" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="170" y="115" text-anchor="middle" font-size="19" fill="#1A1A1A">=SUM(2,3)</text>
<line x1="260" y1="108" x2="310" y2="108" stroke="var(--accent2)" stroke-width="3"/>
<polygon points="310,100 326,108 310,116" fill="var(--accent2)"/>
<g fill="#FFFFFF" stroke="var(--accent2)" stroke-width="2">
  <rect x="340" y="66" width="120" height="44" rx="8"/>
  <rect x="340" y="120" width="120" height="44" rx="8"/>
  <rect x="340" y="174" width="120" height="44" rx="8"/>
</g>
<text x="400" y="94" text-anchor="middle" font-size="19" fill="#1A1A1A">1回目: 5</text>
<text x="400" y="148" text-anchor="middle" font-size="19" fill="#1A1A1A">2回目: 5</text>
<text x="400" y="202" text-anchor="middle" font-size="19" fill="#1A1A1A">3回目: 5</text>
<text x="290" y="272" text-anchor="middle" font-size="19" fill="#666666">何度でも同じ答え — 間違えない前提の道具</text>
<line x1="580" y1="40" x2="580" y2="400" stroke="#E4E4E8" stroke-width="2"/>
<text x="855" y="50" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">生成AI — 確率的</text>
<rect x="620" y="80" width="180" height="56" rx="8" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="710" y="115" text-anchor="middle" font-size="19" fill="#1A1A1A">「要約して」</text>
<line x1="800" y1="108" x2="850" y2="108" stroke="var(--accent)" stroke-width="3"/>
<polygon points="850,100 866,108 850,116" fill="var(--accent)"/>
<g fill="#FFFFFF" stroke="var(--accent)" stroke-width="2">
  <rect x="880" y="66" width="200" height="44" rx="8"/>
  <rect x="880" y="120" width="200" height="44" rx="8"/>
  <rect x="880" y="174" width="200" height="44" rx="8"/>
</g>
<text x="980" y="94" text-anchor="middle" font-size="19" fill="#1A1A1A">1回目: 要点は3つ…</text>
<text x="980" y="148" text-anchor="middle" font-size="19" fill="#1A1A1A">2回目: 本資料では…</text>
<text x="980" y="202" text-anchor="middle" font-size="19" fill="#1A1A1A">3回目: 結論から…</text>
<text x="855" y="272" text-anchor="middle" font-size="19" fill="#666666">確率から言葉を選ぶので毎回少し揺れる</text>
<text x="855" y="302" text-anchor="middle" font-size="19" fill="var(--accent)">間違いが起こりうる前提の道具</text>
</svg>`, svgPortrait: `<svg viewBox="0 0 520 784" width="516" xmlns="http://www.w3.org/2000/svg" font-family="inherit">
<text x="260" y="38" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent2)">Excel — 決定的</text>
<rect x="150" y="56" width="220" height="52" rx="8" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="260" y="89" text-anchor="middle" font-size="19" fill="#1A1A1A">=SUM(2,3)</text>
<line x1="260" y1="112" x2="260" y2="136" stroke="var(--accent2)" stroke-width="3"/>
<polygon points="252,136 260,152 268,136" fill="var(--accent2)"/>
<g fill="#FFFFFF" stroke="var(--accent2)" stroke-width="2">
  <rect x="110" y="160" width="300" height="46" rx="8"/>
  <rect x="110" y="216" width="300" height="46" rx="8"/>
  <rect x="110" y="272" width="300" height="46" rx="8"/>
</g>
<text x="260" y="189" text-anchor="middle" font-size="19" fill="#1A1A1A">1回目: 5</text>
<text x="260" y="245" text-anchor="middle" font-size="19" fill="#1A1A1A">2回目: 5</text>
<text x="260" y="301" text-anchor="middle" font-size="19" fill="#1A1A1A">3回目: 5</text>
<text x="260" y="348" text-anchor="middle" font-size="19" fill="#666666">何度でも同じ答え — 間違えない前提の道具</text>
<line x1="40" y1="380" x2="480" y2="380" stroke="#E4E4E8" stroke-width="2"/>
<text x="260" y="422" text-anchor="middle" font-size="21" font-weight="bold" fill="var(--accent)">生成AI — 確率的</text>
<rect x="150" y="440" width="220" height="52" rx="8" fill="#F6F6F8" stroke="#D8DAE0" stroke-width="2"/>
<text x="260" y="473" text-anchor="middle" font-size="19" fill="#1A1A1A">「要約して」</text>
<line x1="260" y1="496" x2="260" y2="520" stroke="var(--accent)" stroke-width="3"/>
<polygon points="252,520 260,536 268,520" fill="var(--accent)"/>
<g fill="#FFFFFF" stroke="var(--accent)" stroke-width="2">
  <rect x="90" y="544" width="340" height="46" rx="8"/>
  <rect x="90" y="600" width="340" height="46" rx="8"/>
  <rect x="90" y="656" width="340" height="46" rx="8"/>
</g>
<text x="260" y="573" text-anchor="middle" font-size="19" fill="#1A1A1A">1回目: 要点は3つ…</text>
<text x="260" y="629" text-anchor="middle" font-size="19" fill="#1A1A1A">2回目: 本資料では…</text>
<text x="260" y="685" text-anchor="middle" font-size="19" fill="#1A1A1A">3回目: 結論から…</text>
<text x="260" y="732" text-anchor="middle" font-size="19" fill="#666666">確率から言葉を選ぶので毎回少し揺れる</text>
<text x="260" y="762" text-anchor="middle" font-size="19" fill="var(--accent)">間違いが起こりうる前提の道具</text>
</svg>` } },
    point: '同じ「賢い」でも、決定的な道具と確率的な道具はカテゴリが違う',
    note: '「Excelは間違えないのにAIはなぜ間違える?」への入口。深掘り(確率的生成がハルシネーションを生む理由)はF章で行うので、ここでは問いを立てるだけに留める',
  },

  {
    id: 'B-6',
    title: 'まとめ: 覚え方の違いから始まる話',
    msg: '仕組みが分かれば、AIの得意不得意も冷静に判断できます',
    body: { plist: [
      'プログラムは**ルールを教えられて動く**、AIは**データから自分で学ぶ**',
      'AI全体の中に**機械学習 ⊃ 深層学習 ⊃ 生成AI**という入れ子がある',
      '決定的なExcelと確率的な生成AIは、そもそも**比べる土俵が違う**道具',
      'AIは万能の置き換えではなく、**得意な仕事を分担する**道具として使う',
    ] },
    point: '覚え方の違いを知れば、AIとの付き合い方が見えてくる',
    note: 'クリアの目安: 「教える/学ぶ」の違いと、AI⊃機械学習⊃深層学習⊃生成AIの入れ子構造を自分の言葉で説明できること。次はD章(生成AIの仕組み)でLLMの中身に入る',
  },
]);
