/* ============================================================
   サイト設定 — このファイルが設定の唯一の正本
   エンジン(js/ css/ tools/)はここ以外にサイト固有の値を持たない。
   全ページが最初に読み込む。生成物(manifest.json / functions/.env /
   firestore.rules のオーナー欄)は `node tools/gen-config.js` が作る。
   ============================================================ */
(function (root) {
'use strict';
var SITE = {
  name: '学習ノート',
  shortName: '学習ノート',
  description: 'このサイトが何を教えるのかを1行で',
  copyright: '© 2026 学習ノート',
  lang: 'ja',

  /* ---- ブランド ----
     js/brand.js が documentElement のCSS変数に流し込む。
     各CSSの :root に既定値があるので、JSが無くても表示は崩れない */
  brand: {
    accent: '#047857',        // --brand      意味・操作の主色
    accentDeep: '#065F46',    // --brand-deep hover・押し込み
    accentSoft: '#E8F4EF',    // --brand-soft 面の淡い塗り
    accentLine: '#C2E0D3',    // --brand-line 枠線
    amber: '#B45309',         // --amber      達成の差し色
    amberSoft: '#FBEEDC',     // --amber-soft
    bg: '#F7F7F5',            // 紙色(PWAのbackground_colorにも使う)
  },

  /* ---- コンテンツの置き場 ----
     変えるときは各HTMLの <script src="content/registry.js"> 等も揃えること
     (tools/health-check.sh が食い違いを検出する) */
  content: { root: 'content', audioRoot: 'out/audio' },

  /* ---- 機能のオンオフ ---- */
  modules: { watch: true, podcast: true, news: false, admin: true, search: true, onboarding: false },

  /* ---- オンボーディング診断。questions が空なら診断を出さない ---- */
  onboarding: {
    questions: [],
    courseByGoal: [],
    levelByDistance: [1, 2, 3, 4],
    levelNames: {
      1: '入門 — たとえ話中心に',
      2: 'やさしい — 身近な実例で',
      3: '標準 — 実例と数字でしっかり',
      4: 'くわしい — 背景と論争まで',
      5: '専門 — 数式も含めて',
    },
    pace: [],
  },

  /* ---- ログイン前LP(auth.provider が 'none' のときは使われない) ---- */
  landing: {
    kicker: '',
    headline: 'ここに一番伝えたいことを。',
    sub: 'サブコピー。何が学べるサイトなのかを2〜3行で。',
    loginNote: '許可されたアカウントで利用できます',
    slideIds: ['F-1', 'F-2', 'F-5'],  // LPで実際に動かすスライド
    slideUnit: 'F',
    textbookUnit: 'D',                 // 深さスライダーのデモに使う教科書
    // スライドが取れないときのテキスト抜粋。空配列なら授業デモの枠ごと出さない
    fallbackSlides: [],
    // ログイン前に配信を許すファイル(コンテンツ/音声ルートからの相対パス)
    publicPaths: [],
  },

  /* ---- 認証 ----
     provider: 'none'     = バックエンドなし。ログイン不要、進捗はlocalStorageのみ。
                            Firebase SDK を1バイトも読み込まない(既定・まずはこれで動く)
               'firebase' = Googleログイン + Firestoreロール
     mode:     'allowlist' = Firestore users/{uid}.role で個別に許可
               'domain'    = 組織のGoogle Workspaceドメインで一括許可
               'open'      = ログインだけ求めてロールは見ない
     owners は firestore.rules と functions にも波及する(tools/gen-config.js が生成) */
  auth: {
    provider: 'none',
    mode: 'allowlist',
    domains: [],                       // 例: ['example.co.jp']
    owners: [],                        // 例: ['you@example.com']
    firebase: { apiKey: '', authDomain: '', projectId: '' },
    sdkVersion: '10.14.1',
  },

  /* ---- オーサリング(教材を作る・保つ) ----
     制作スキル(skills/)と保守ツールが読む。
     verify.mode:
       'public'   … 公開情報が対象。新しい主張には一次ソースURLを必須にする
       'internal' … 公開されていない資料が対象。渡した情報源が正で、外部での裏取りは求めない。
                    出典は情報源内の位置(ファイルパス+見出し)。情報源に無いことは書かせない
       'mixed'    … 固有の仕様は internal、一般的な文脈は public。出典表記で区別する */
  authoring: {
    subject: '',                       // 例: 'プロダクトXの使い方'
    audience: '',                      // 例: '非エンジニアの利用者'
    verify: { mode: 'public' },
    sources: [],                       // 例: [{ id:'prd', type:'repo', path:'../product', include:['docs/**'] }]
    watch: [],                         // 更新時に教材をGrepする固有名詞
    cadence: { high: 30, mid: 90, low: 180 },
  },

  /* ---- デプロイ(provider:'none' なら空でよい) ---- */
  deploy: { firebaseProject: '', contentBucket: '', region: 'asia-northeast1' },
};

root.SITE = SITE;
/* Node(tools/*.js)からも require できるようにする */
if (typeof module !== 'undefined' && module.exports) module.exports = SITE;
})(typeof window !== 'undefined' ? window : globalThis);
