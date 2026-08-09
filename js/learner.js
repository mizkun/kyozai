/* ============================================================
   学習者面の共有ロジック(ホーム/ライブラリで使用)
   - 進捗ストア: localStorage(即描画)⇄ Firestore users/{uid}/progress(正)
   - ユニット行のHTML生成とイベント束ね
   前提: data/registry.js 読み込み済み、auth-gate.js が 'authready' を発火
   ============================================================ */
(function () {
  'use strict';
  var D = window.DECK;
  var regById = {};
  (D.registry || []).forEach(function (r) { regById[r.id] = r; });

  // 機能のオンオフ(site.config.js の modules)。未指定は有効
  var MODS = (window.SITE && window.SITE.modules) || {};
  // unitRow() 内のローカル変数 on と衝突しない名前にする
  var modOn = function (k) { return MODS[k] !== false; };
  var COPY = (window.SITE && window.SITE.copy) || {};

  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---- 進捗ストア ----
     done(しおり)に加えて、教材種類ごとの修了記録を持つ:
     recMap = { unitId: { textbookAt/lessonAt/podcastAt: ms } }
     契機: 教科書=章末しおりON / 授業=視聴で最終スライド到達 / Podcast=聴了。記録は取り消さない */
  var doneSet = new Set(JSON.parse(localStorage.getItem('learnDone') || '[]'));
  var recMap = JSON.parse(localStorage.getItem('learnRecs') || '{}') || {};
  var REC_KEYS = ['textbookAt', 'lessonAt', 'podcastAt'];
  var progCol = null;
  var listeners = [];
  function saveLocal() { localStorage.setItem('learnDone', JSON.stringify(Array.from(doneSet))); }
  function saveRecs() { localStorage.setItem('learnRecs', JSON.stringify(recMap)); }
  function notify() { listeners.forEach(function (cb) { try { cb(); } catch (e) {} }); }
  function pushRemote(id, on) {
    if (!progCol) return;
    // OFFはdoneフィールドのみ消す(docごと消すと同居する修了記録まで消えるため)
    progCol.doc(id).set({
      done: on ? true : firebase.firestore.FieldValue.delete(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }).catch(function () {});
  }
  function pushRec(id, patch) {
    if (!progCol) return;
    patch.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
    progCol.doc(id).set(patch, { merge: true }).catch(function () {});
  }
  document.addEventListener('authready', function (ev) {
    var user = ev.detail && ev.detail.user;
    if (!user || typeof firebase === 'undefined' || !firebase.firestore) return;
    progCol = firebase.firestore().collection('users').doc(user.uid).collection('progress');
    progCol.get().then(function (snap) {
      var remote = new Set();
      var remoteRecs = {};
      snap.forEach(function (d) {
        var v = d.data() || {};
        if (v.done) remote.add(d.id);
        REC_KEYS.forEach(function (k) {
          if (v[k]) (remoteRecs[d.id] = remoteRecs[d.id] || {})[k] = v[k];
        });
      });
      // 初回移行: ローカルだけの完了はFirestoreへ、リモートだけの完了はローカルへ(修了記録も同様)
      doneSet.forEach(function (id) { if (!remote.has(id)) pushRemote(id, true); });
      var changed = false;
      remote.forEach(function (id) { if (!doneSet.has(id)) { doneSet.add(id); changed = true; } });
      if (changed) saveLocal();
      Object.keys(recMap).forEach(function (id) {
        var diff = {};
        REC_KEYS.forEach(function (k) {
          if (recMap[id][k] && !(remoteRecs[id] || {})[k]) diff[k] = recMap[id][k];
        });
        if (Object.keys(diff).length) pushRec(id, diff);
      });
      var recChanged = false;
      Object.keys(remoteRecs).forEach(function (id) {
        REC_KEYS.forEach(function (k) {
          if (remoteRecs[id][k] && !(recMap[id] || {})[k]) {
            (recMap[id] = recMap[id] || {})[k] = remoteRecs[id][k];
            recChanged = true;
          }
        });
      });
      if (recChanged) saveRecs();
      if (changed || recChanged) notify();
    }).catch(function () {});
  });

  var progress = {
    has: function (id) { return doneSet.has(id); },
    count: function () { return doneSet.size; },
    toggle: function (id) {
      var on = !doneSet.has(id);
      if (on) doneSet.add(id); else doneSet.delete(id);
      saveLocal(); pushRemote(id, on);
      return on;
    },
    setDone: function (id) {
      if (doneSet.has(id)) return;
      doneSet.add(id); saveLocal(); pushRemote(id, true); notify();
    },
    // 教材種類の修了を記録する。kind = 'textbook' | 'lesson' | 'podcast'
    mark: function (id, kind) {
      var k = kind + 'At';
      if (REC_KEYS.indexOf(k) < 0 || !regById[id]) return;
      var r = recMap[id] || (recMap[id] = {});
      if (r[k]) return;
      r[k] = Date.now();
      saveRecs();
      var patch = {};
      patch[k] = r[k];
      pushRec(id, patch);
      notify();
    },
    recs: function (id) { return recMap[id] || {}; },
    recCount: function (kind) {
      var k = kind + 'At', n = 0;
      Object.keys(recMap).forEach(function (id) { if (recMap[id][k] && regById[id]) n++; });
      return n;
    },
    onChange: function (cb) { listeners.push(cb); },
  };

  /* ---- ユニット行 ---- */
  function unitRow(id) {
    var r = regById[id];
    if (!r) return '';
    var on = doneSet.has(id);
    return '<div class="ds-urow" data-u="' + esc(id) + '">' +
      '<button class="done ' + (on ? 'on' : '') + '" title="しおりを挟む(読了)">' + (on ? window.ICON('bookmark', 'icf') : '') + '</button>' +
      '<div class="name">' + esc(r.name) + '<small>' + esc(r.lead || '') + '</small></div>' +
      '<div class="acts">' +
        '<a href="textbook.html#ch=' + esc(id) + '">教科書</a>' +
        (modOn('watch') ? '<a href="watch.html#watch=' + esc(id) + '">授業</a>' : '') +
        (modOn('podcast') ? '<a href="podcast.html#u=' + esc(id) + '">Podcast</a>' : '') +
      '</div></div>';
  }

  function bindRows(root, onToggle) {
    root.querySelectorAll('.done').forEach(function (b) {
      b.onclick = function () {
        var id = b.closest('.ds-urow').dataset.u;
        var on = progress.toggle(id);
        b.classList.toggle('on', on);
        b.innerHTML = on ? window.ICON('bookmark', 'icf') : '';
        if (onToggle) onToggle(id, on);
      };
    });
  }

  /* ---- 自前オーディオUI(ネイティブaudio controlsの置き換え) ----
     使い方: LEARN.audioUI(hostEl, src, { onReady, onError })
     速度はナレーション/Podcastと共通のnarSpeedを使う */
  function audioUI(host, src, opts) {
    opts = opts || {};
    var a = new Audio();
    a.addEventListener('play', function () { nowbar.show(a, opts.title || ''); });
    a.preload = 'metadata';
    var SPD = [1, 1.1, 1.25, 1.5];
    var spd = function () { return +(localStorage.getItem('narSpeed') || 1) || 1; };
    var fmt = function (s2) {
      if (!isFinite(s2)) return '0:00';
      s2 = Math.max(0, Math.round(s2));
      return Math.floor(s2 / 60) + ':' + String(s2 % 60).padStart(2, '0');
    };
    host.innerHTML = '<div class="ds-aplayer">' +
      '<button class="pp" type="button" title="再生/一時停止">' + window.ICON('play', 'icf') + '</button>' +
      '<input type="range" class="seek" min="0" max="100" step="0.1" value="0">' +
      '<span class="time">0:00</span>' +
      '<button class="spd" type="button" title="再生速度">' + spd() + '×</button>' +
      '</div>';
    var pp = host.querySelector('.pp');
    var seek = host.querySelector('.seek');
    var time = host.querySelector('.time');
    var spdBtn = host.querySelector('.spd');
    pp.onclick = function () {
      if (a.paused) { a.playbackRate = spd(); a.play().catch(function () {}); }
      else a.pause();
    };
    spdBtn.onclick = function () {
      var next = SPD[(SPD.indexOf(spd()) + 1) % SPD.length] || 1;
      localStorage.setItem('narSpeed', next);
      a.playbackRate = next;
      spdBtn.textContent = next + '×';
    };
    seek.oninput = function () { if (isFinite(a.duration)) a.currentTime = a.duration * seek.value / 100; };
    a.addEventListener('play', function () { pp.innerHTML = window.ICON('pause', 'icf'); });
    a.addEventListener('pause', function () { pp.innerHTML = window.ICON('play', 'icf'); });
    a.addEventListener('timeupdate', function () {
      if (isFinite(a.duration) && a.duration > 0) {
        seek.value = (a.currentTime / a.duration * 100).toFixed(1);
        time.textContent = fmt(a.currentTime) + ' / ' + fmt(a.duration);
      }
    });
    a.addEventListener('loadedmetadata', function () {
      time.textContent = '0:00 / ' + fmt(a.duration);
      if (opts.onReady) opts.onReady();
    });
    a.addEventListener('error', function () { if (opts.onError) opts.onError(); });
    a.src = src;
    return { audio: a };
  }

  /* ---- ヘッダー/ボトムナビ(共通シェル) ----
     検索バーは全ページ共通。ホーム=その場絞り込み(教科書本文まで検索) /
     その他=Enterでホームの検索(index.html#q=)へ */
  function shell(active) {
    var hasSearch = modOn('search');
    var widthClass = active === 'podcast' ? ' player' : '';
    var placeholder = active === 'home'
      ? (COPY.searchHome || '教材・本文を探す')
      : (COPY.searchOther || '教材を検索');
    var center = hasSearch
      ? '<label class="ds-search ds-nav-search" id="searchbox">' + window.ICON('search') + '<input type="search" id="q" placeholder="' + placeholder + '"></label>'
      : '';
    setTimeout(function () { bindAccountMenu(window.AUTH_USER); bindTopNavScroll(); bindNavSearch(active); }, 0);
    return {
      top: '<div class="ds-topnav' + (hasSearch ? ' has-search' : '') + widthClass + '"><div class="in">' +
        '<a class="ds-wordmark" href="./" title="トップ" aria-label="トップ"><span class="mk">' + window.ICON('bookmark', 'icf') + '</span></a>' +
        center +
        '<span class="ds-account"><button class="ds-avatar" id="ds-avatar" type="button" aria-label="アカウントメニュー"></button>' +
        '<span class="ds-menu" id="ds-account-menu"><a href="records.html">学習の記録</a><a href="changelog.html">更新履歴</a>' +
        (modOn('admin') ? '<a href="admin/">研修セット作成</a>' : '') +
        ((window.SITE && window.SITE.auth && window.SITE.auth.provider === 'none') ? '' : '<button type="button" id="ds-logout">ログアウト</button>') +
        '</span></span></div></div>',
      bottom: '',
    };
  }

  // ホーム以外のヘッダ検索: Enter(またはモバイルの検索キー)でホームの検索へ
  function bindNavSearch(active) {
    if (active === 'home') return; // ホームは自前でその場絞り込みに使う
    var q = document.getElementById('q');
    if (!q || q.dataset.navBound) return;
    q.dataset.navBound = '1';
    var go = function () {
      var v = (q.value || '').trim();
      if (v) location.href = 'index.html#q=' + encodeURIComponent(v);
    };
    q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') go(); });
    q.addEventListener('search', go);
  }

  function bindTopNavScroll() {
    var nav = document.querySelector('.ds-topnav.has-search');
    if (!nav || nav.dataset.scrollBound) return;
    nav.dataset.scrollBound = '1';
    var sync = function () { nav.classList.toggle('is-scrolled', window.scrollY > 36); };
    sync();
    window.addEventListener('scroll', sync, { passive: true });
  }

  function bindAccountMenu(u) {
    var el = document.getElementById('ds-avatar');
    var menu = document.getElementById('ds-account-menu');
    var logout = document.getElementById('ds-logout');
    if (!el || !menu || !logout) return;
    if (u) el.textContent = (u.displayName || u.email || '?').charAt(0);
    else el.innerHTML = window.ICON('chev-d');
    if (!el.dataset.bound) {
      el.dataset.bound = '1';
      el.onclick = function (ev) {
        ev.stopPropagation();
        menu.classList.toggle('open');
      };
      document.addEventListener('click', function () { menu.classList.remove('open'); });
      menu.onclick = function (ev) { ev.stopPropagation(); };
    }
    logout.onclick = function () {
      menu.classList.remove('open');
      try { localStorage.removeItem('aitbAuthRoleV1'); } catch (e) {}
      // 保護配信のセッションクッキーも破棄(ゲートウェイ未稼働なら404で無害)
      try { fetch('/api/logout', { method: 'POST' }).catch(function () {}); } catch (e) {}
      try { sessionStorage.removeItem('aitbSessReload'); } catch (e) {}
      if (window.firebase && firebase.apps && firebase.apps.length && firebase.auth) {
        firebase.auth().signOut().finally(function () { location.href = './'; });
      } else {
        location.href = './';
      }
    };
  }

  // アバターの頭文字(ログイン後に反映)
  document.addEventListener('authready', function (ev) {
    var u = ev.detail && ev.detail.user;
    bindAccountMenu(u);
  });

  /* ---- 再生中の常駐バー: audioUIで音が鳴ったらどのページでも下部に出す ---- */
  var nowbar = (function () {
    var el = null, cur = null, title = '';
    function paint() {
      if (!el) return;
      var playing = cur && !cur.paused;
      el.innerHTML =
        '<button class="pp" title="再生/一時停止">' + window.ICON(playing ? 'pause' : 'play', 'icf') + '</button>' +
        '<span class="tt">' + esc(title) + '<small>' + (playing ? '再生中' : '一時停止中') + '</small></span>' +
        '<button class="op x" title="閉じる">' + window.ICON('x') + '</button>';
      el.querySelector('.pp').onclick = function () {
        if (!cur) return;
        if (cur.paused) cur.play().catch(function () {}); else cur.pause();
      };
      el.querySelector('.x').onclick = hide;
    }
    function hide() {
      if (cur) cur.pause();
      if (el) { el.remove(); el = null; }
      var pod = document.getElementById('ds-mini-pod');
      if (pod) pod.style.display = '';
    }
    function show(audio, t) {
      title = t || 'audio';
      if (cur && cur !== audio) cur.pause(); // 二重再生を防ぐ
      if (cur !== audio) {
        cur = audio;
        audio.addEventListener('play', paint);
        audio.addEventListener('pause', paint);
        audio.addEventListener('ended', function () { if (cur === audio) hide(); });
      }
      if (!el) {
        el = document.createElement('div');
        el.className = 'ds-mini live';
        document.body.appendChild(el);
      }
      var pod = document.getElementById('ds-mini-pod');
      if (pod) pod.style.display = 'none';
      paint();
    }
    return { show: show, hide: hide };
  })();

  /* ---- ミニプレイヤー: podcast.htmlの再生状態(podState)を引き継いで
     どのページでも続きから聞ける。自動再生制限があるため再開はワンタップ ---- */
  (function () {
    if (window.NO_MINI) return; // podcast.html本体では出さない
    var KEY = 'podState';
    var st = null;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!st || !Array.isArray(st.ids) || st.ids.length === 0) return;
    if (Date.now() - (st.ts || 0) > 24 * 3600 * 1000) return; // 1日で失効
    var nameOf = function (id) {
      if (id === '__news') return '最新ニュース';
      return (regById[id] || {}).name || id;
    };
    var aroot = (window.SITE && window.SITE.content && window.SITE.content.audioRoot) || 'out/audio';
    var srcOf = function (id) {
      return id === '__news' ? aroot + '/news/latest.mp3' : aroot + '/podcast/' + id + '.mp3';
    };
    if (!regById[st.ids[st.pos]] && st.ids[st.pos] !== '__news') return;

    var audio = null;
    var bar = document.createElement('div');
    bar.className = 'ds-mini';
    bar.id = 'ds-mini-pod';
    function save() {
      st.ts = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
    }
    function paint() {
      var playing = audio && !audio.paused;
      bar.innerHTML =
        '<button class="pp" title="再生/一時停止">' + window.ICON(playing ? 'pause' : 'play', 'icf') + '</button>' +
        '<a class="tt" href="podcast.html">' + esc(nameOf(st.ids[st.pos])) + '<small>' + (playing ? '再生中' : 'タップで続きから') + '</small></a>' +
        '<button class="op x" title="閉じる">' + window.ICON('x') + '</button>';
      bar.querySelector('.pp').onclick = toggle;
      bar.querySelector('.x').onclick = function () {
        if (audio) audio.pause();
        try { localStorage.removeItem(KEY); } catch (e) {}
        bar.remove();
      };
    }
    function media(id) {
      if (!('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: nameOf(id), artist: ((window.SITE && window.SITE.name) || '') + ' Podcast',
          artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
        });
      } catch (e) {}
    }
    function playAt(pos, t) {
      st.pos = pos;
      if (!audio) {
        audio = new Audio();
        audio.addEventListener('timeupdate', function () {
          st.t = audio.currentTime;
          if (Math.floor(audio.currentTime) % 3 === 0) save();
        });
        audio.addEventListener('play', paint);
        audio.addEventListener('pause', function () { st.paused = true; save(); paint(); });
        audio.addEventListener('ended', function () {
          var id = st.ids[st.pos];
          if (id !== '__news') { progress.mark(id, 'podcast'); progress.setDone(id); }
          if (st.pos < st.ids.length - 1) playAt(st.pos + 1, 0);
          else paint();
        });
        audio.addEventListener('error', function () {
          if (st.pos < st.ids.length - 1) setTimeout(function () { playAt(st.pos + 1, 0); }, 800);
        });
      }
      audio.src = srcOf(st.ids[st.pos]);
      audio.currentTime = t || 0;
      audio.playbackRate = +(localStorage.getItem('narSpeed') || 1) || 1;
      st.paused = false; st.t = t || 0; save();
      media(st.ids[st.pos]);
      audio.play().catch(function () { st.paused = true; paint(); });
      paint();
    }
    function toggle() {
      if (audio && !audio.paused) { audio.pause(); return; }
      if (audio && audio.src) { st.paused = false; save(); audio.play().catch(function () {}); paint(); return; }
      playAt(st.pos, st.t || 0);
    }
    function mount() { document.body.appendChild(bar); paint(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  })();

  // PWA: Service Worker登録(学習者面の全ページで)
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }

  window.LEARN = { esc: esc, regById: regById, progress: progress, unitRow: unitRow, bindRows: bindRows, shell: shell, audioUI: audioUI };
})();
