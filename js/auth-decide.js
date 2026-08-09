/* ============================================================
   認可判定(純関数) — auth-gate.js から使用
   require: ページが要求する権限 'owner'(管理面) | 'member'(学習面)。既定は安全側の 'owner'
   role:    users/{uid}.role = 'owner' | 'trainer' | 'member' | 'pending' | null
   返り値:  'allow' | 'pending' | 'deny'
   ============================================================ */
(function (root) {
  'use strict';
  function authDecide(require, role) {
    var req = require === 'member' ? 'member' : 'owner';
    if (role === 'pending') return 'pending';
    if (req === 'owner') return (role === 'owner' || role === 'trainer') ? 'allow' : 'deny';
    return (role === 'owner' || role === 'trainer' || role === 'member') ? 'allow' : 'deny';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = authDecide;
  else root.AUTH_DECIDE = authDecide;
})(this);
