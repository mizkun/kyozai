/* ============================================================
   研修セットspec文字列の変換(純関数) — js/app.js から使用
   形式: "!nosum,^%E5%9F%BA%E7%A4%8E,B:1,~%E4%BC%91%E6%86%A9:%E3%83%A1%E3%83%A2"
   - "ID:level"        … ユニット(従来形式のまま後方互換)
     サフィックス ".c0/.c1"=扉 ".s0/.s1"=まとめ のユニット単位オーバーライド(省略時=全体設定に従う)
   - "~<キャプション>" / "~<ラベル>:<キャプション>" … 区切りスライド(ラベル省略時=デモ)
   - "^<タイトル>" / "^<タイトル>:<リード>"          … 扉スライド
   - "*<タイトル>" / "*<タイトル>:<サブ>"            … レクチャー全体のタイトルページ(センター寄せ)
   - "'" / "'<見出し>" … アジェンダページ(内容は流れの扉から自動。見出し既定=アジェンダ)
   - "!nocover" / "!nosum" … 全体の表示既定(ユニット扉/まとめを隠す。省略時=表示)
   (文言はすべてencodeURIComponent。生コロンは区切りにだけ現れる)
   エントリ: { unit, level, cover?, sum? } | { demo, label? } | { section, lead? } | { lect, sub? } | { agenda } | { opt }
   テスト: node tests/deck-spec.test.js
   ============================================================ */
(function (root) {
  'use strict';
  function dec(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; /* 壊れた%はそのまま */ }
  }
  function parseSpec(specStr) {
    var out = [];
    String(specStr || '').split(',').forEach(function (ent) {
      if (!ent) return;
      if (ent.charAt(0) === '~') {
        var body = ent.slice(1);
        var j = body.indexOf(':');
        if (j < 0) out.push({ demo: dec(body) });
        else out.push({ demo: dec(body.slice(j + 1)), label: dec(body.slice(0, j)) });
        return;
      }
      if (ent.charAt(0) === '^') {
        var b2 = ent.slice(1);
        var j2 = b2.indexOf(':');
        if (j2 < 0) out.push({ section: dec(b2) });
        else {
          var lead = dec(b2.slice(j2 + 1));
          if (lead) out.push({ section: dec(b2.slice(0, j2)), lead: lead });
          else out.push({ section: dec(b2.slice(0, j2)) });
        }
        return;
      }
      if (ent.charAt(0) === '*') {
        var b3 = ent.slice(1);
        var j3 = b3.indexOf(':');
        if (j3 < 0) out.push({ lect: dec(b3) });
        else {
          var sub = dec(b3.slice(j3 + 1));
          if (sub) out.push({ lect: dec(b3.slice(0, j3)), sub: sub });
          else out.push({ lect: dec(b3.slice(0, j3)) });
        }
        return;
      }
      if (ent.charAt(0) === "'") {
        var b4 = ent.slice(1);
        out.push({ agenda: b4 ? dec(b4) : 'アジェンダ' });
        return;
      }
      if (ent.charAt(0) === '!') {
        out.push({ opt: ent.slice(1) });
        return;
      }
      var parts = ent.split('.');
      var head = parts[0];
      var i = head.indexOf(':');
      var id = i < 0 ? head : head.slice(0, i);
      var lv = i < 0 ? NaN : +head.slice(i + 1);
      var u = { unit: id, level: lv === 1 || lv === 2 || lv === 3 ? lv : null };
      for (var p = 1; p < parts.length; p++) {
        var fm = /^([cs])([01])$/.exec(parts[p]);
        if (!fm) continue; // 未知のサフィックスは無視(前方互換)
        if (fm[1] === 'c') u.cover = fm[2] === '1';
        else u.sum = fm[2] === '1';
      }
      out.push(u);
    });
    return out;
  }
  function buildSpec(entries) {
    return (entries || []).map(function (e) {
      if (e.demo != null) {
        var lab = e.label != null && e.label !== '' && e.label !== 'デモ'
          ? encodeURIComponent(e.label) + ':' : '';
        return '~' + lab + encodeURIComponent(e.demo);
      }
      if (e.section != null) {
        return '^' + encodeURIComponent(e.section) + (e.lead ? ':' + encodeURIComponent(e.lead) : '');
      }
      if (e.lect != null) {
        return '*' + encodeURIComponent(e.lect) + (e.sub ? ':' + encodeURIComponent(e.sub) : '');
      }
      if (e.agenda != null) {
        return "'" + (e.agenda && e.agenda !== 'アジェンダ' ? encodeURIComponent(e.agenda) : '');
      }
      if (e.opt != null) return '!' + e.opt;
      var s = e.unit + ':' + (e.level || 1);
      if (e.cover != null) s += '.c' + (e.cover ? 1 : 0);
      if (e.sum != null) s += '.s' + (e.sum ? 1 : 0);
      return s;
    }).join(',');
  }
  // GUID専用URLのパス解釈: /lecture/<guid>=投影 /text/<guid>=教科書 /podcast/<guid>=Podcast
  // 返り値はルート相対のハッシュ形式URL(go.htmlが '/'+これ へreplaceする)。対象外はnull
  function parseGoPath(pathname) {
    var m = String(pathname || '').match(/^\/(lecture|text|podcast)\/([A-Za-z0-9]{4,32})\/?$/);
    if (!m) return null;
    if (m[1] === 'lecture') return 'admin/#deck=' + m[2];
    if (m[1] === 'text') return 'textbook.html#deck=' + m[2];
    return 'podcast.html#deck=' + m[2];
  }
  var api = { parseSpec: parseSpec, buildSpec: buildSpec, parseGoPath: parseGoPath };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DECKSPEC = api;
})(this);
