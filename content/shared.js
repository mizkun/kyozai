/* ============================================================
   共有データ: ニュース解読記事(仕掛け①)
   ★記事を差し替えるときはこのファイルを更新する。
   - article-plain : ハイライト無し(AF ビフォー / E4 冒頭)
   - article-terms : 全用語ハイライト(Q アフター)
   ※E4 の解読スライド(E4-2〜E4-4)は「そのスライドで扱う用語だけ」を
     ハイライトした変種を持つため、記事差し替え時は E4.js も更新する
   ============================================================ */
window.DECK.shared = {
  'article-plain': `<div class="article-box"><div class="a-title">Solara AI、新モデル「Solara-7」を発表</div><div class="a-src">テックデイリー・2026年6月28日</div><p>Solara AIは28日、新しい生成AIモデル「Solara-7」を発表した。今回のモデルはテキストに加えて画像や音声も同時に扱えるマルチモーダルLLMで、一度に読み込めるコンテクストウィンドウは200万トークンに拡大された。同社によると、主要ベンチマークでは推論性能が前世代から大きく向上し、複数の作業を自律的にこなすエージェント用途にも対応するという。モデルはAPI経由で提供されるほか、オープンウェイト版も近く公開予定。一方で、事実と異なる内容をそれらしく語るハルシネーションは完全には解消されておらず、同社幹部は「AGIへの一歩だが、まだ発展途上」と述べた。</p></div>`,
  'article-terms': `<div class="article-box"><div class="a-title">Solara AI、新モデル「Solara-7」を発表</div><div class="a-src">テックデイリー・2026年6月28日</div><p>Solara AIは28日、新しい<span class="term">生成AI</span>モデル「Solara-7」を発表した。今回のモデルはテキストに加えて画像や音声も同時に扱える<span class="term">マルチモーダル</span><span class="term">LLM</span>で、一度に読み込める<span class="term">コンテクストウィンドウ</span>は200万<span class="term">トークン</span>に拡大された。同社によると、主要<span class="term">ベンチマーク</span>では<span class="term">推論</span>性能が前世代から大きく向上し、複数の作業を自律的にこなす<span class="term">エージェント</span>用途にも対応するという。モデルは<span class="term">API</span>経由で提供されるほか、<span class="term">オープンウェイト</span>版も近く公開予定。一方で、事実と異なる内容をそれらしく語る<span class="term">ハルシネーション</span>は完全には解消されておらず、同社幹部は「<span class="term">AGI</span>への一歩だが、まだ発展途上」と述べた。</p></div>`,
};
