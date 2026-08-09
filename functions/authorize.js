/* ============================================================
   配信ゲートウェイの認可判定(純関数・依存なし)
   ここがサーバ側の正。クライアント(js/auth-gate.js)はUIゲートに過ぎず、
   クライアントを騙してもこの関数が false を返せばコンテンツは配られない。
   テスト: node tests/authorize.test.js
   ============================================================ */
'use strict';

const ALLOWED_ROLES = ['owner', 'trainer', 'member'];

/**
 * @param decoded verifyIdToken / verifySessionCookie の結果
 * @param cfg     { mode, owners[], domains[] }
 * @param role    Firestore users/{uid}.role(未取得なら null)
 */
function decideAllowed(decoded, cfg, role) {
  if (!decoded || !decoded.uid) return false;
  const mode = (cfg && cfg.mode) || 'allowlist';
  const owners = ((cfg && cfg.owners) || []).map((s) => String(s).toLowerCase());
  const domains = ((cfg && cfg.domains) || []).map((s) => String(s).toLowerCase());
  const email = String(decoded.email || '').toLowerCase();

  // ブートストラップオーナー(Firestoreに文書が無くても通す)
  if (email && owners.includes(email)) return true;

  // Firestoreのロールはどのモードでも有効
  if (role && ALLOWED_ROLES.includes(role)) return true;

  if (mode === 'open') return true;

  if (mode === 'domain') {
    if (!domains.length) return false;            // 空配列を「全許可」にしない
    if (decoded.email_verified !== true) return false;
    const p = decoded.firebase && decoded.firebase.sign_in_provider;
    if (p !== 'google.com') return false;         // パスワード登録で社用ドメインを騙れないように
    const at = email.lastIndexOf('@');
    if (at < 0) return false;
    return domains.includes(email.slice(at + 1)); // 完全一致のみ(サブドメイン・後方一致を通さない)
  }

  if (mode === 'allowlist') return false;
  return false;                                    // 未知のモードはフェイルクローズ
}

module.exports = { decideAllowed, ALLOWED_ROLES };
