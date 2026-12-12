/* Team chat for the Wednesday Night Scramble (dev first, Dec 12, 2026).
   David: "something like TeamReach, where people can communicate at the cheapest option".
   A Team tab in the member view: every member posts, everyone sees it live, 👍 to agree. David,
   Karey and Clint can post a 📣 announcement (to everyone, or only this week's players), which is
   pinned at the top of Team and shows as a banner on My Wednesday for 2 days. A player deletes his
   own posts; the Commissioners can delete any.
   Messages live in wns2/chat/messages (the league database), which members can already read and
   write, so no rules change is needed on dev. Phone notifications (free, Firebase Cloud Messaging)
   come next. Loaded by dev/app.html before member-view.js, which calls window.WNSChat.
   © 2026 Money Shots Golf. All rights reserved. */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  };
  var KEEP = 150; // newest messages kept on screen
  var BANNER_MS = 2 * 86400000; // an announcement shows on My Wednesday for 2 days
  var col = function () { return firebase.firestore().collection('wns2').doc('chat').collection('messages'); };
  var msgs = []; // newest last
  var loaded = false;
  var draft = '';
  var announce = false, toWeek = false;
  var sending = false;
  var error = '';
  var seenAt = Number(store.get('wns-chat-seen') || 0);
  var openNow = false; // Team tab on screen
  var isOwner = function () { return !!(window.WNSAuth && WNSAuth.owner); };
  var myUid = function () { return window.WNSAuth && WNSAuth.user ? WNSAuth.user.uid : ''; };
  var redraw = function () { if (typeof window.mvRender === 'function') window.mvRender(); };
  var ms = function (m) { return m.at && m.at.toMillis ? m.at.toMillis() : (m.localAt || Date.now()); };

  /** Is this player signed up for this week (for "this week's players" announcements)? */
  function playingThisWeek(name) {
    try { return !!(name && state.playing && state.playing[name]); } catch (e) { return false; }
  }
  /** Messages this player should see (a this-week announcement only reaches this week's players). */
  function visible(name) {
    return msgs.filter(function (m) {
      if (m.deleted) return false;
      if (m.to === 'week' && !isOwner() && !playingThisWeek(name) && m.uid !== myUid()) return false;
      return true;
    });
  }

  function listen() {
    col().orderBy('at', 'desc').limit(KEEP).onSnapshot(function (snap) {
      // Follow new messages only if he's already at the bottom (not while he reads back).
      var b = document.querySelector('#mv .mv-body');
      var atBottom = !b || b.scrollHeight - b.scrollTop - b.clientHeight < 160;
      msgs = snap.docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }).reverse();
      loaded = true; error = '';
      if (openNow) markSeen();
      redraw();
      if (openNow && atBottom) setTimeout(toBottom, 30);
    }, function (e) { console.warn('chat', e); error = 'Couldn’t load messages. Check your signal and reopen the app.'; loaded = true; redraw(); });
  }

  function markSeen() {
    var last = msgs.length ? ms(msgs[msgs.length - 1]) : 0;
    if (last > seenAt) { seenAt = last; store.set('wns-chat-seen', String(seenAt)); }
  }

  /** Unread count for the Team tab badge (not counting his own posts). */
  function unread(name) {
    if (openNow) return 0;
    return visible(name).filter(function (m) { return ms(m) > seenAt && m.uid !== myUid(); }).length;
  }

  var when = function (t) {
    var d = new Date(t), now = new Date();
    var time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return time;
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday ' + time;
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + time;
  };
  // Links in a message open in a new tab; everything else is plain text.
  var linkify = function (s) { return esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>'); };

  function bubble(m, name) {
    var mine = m.uid && m.uid === myUid();
    var likes = Object.keys(m.likes || {});
    var iLike = likes.indexOf(myUid()) >= 0;
    var canDel = mine || isOwner();
    if (m.kind === 'announce') {
      return '<div class="tc-ann" id="m-' + esc(m.id) + '"><div class="tc-annhead">📣 ' + (m.to === 'week' ? 'TO THIS WEEK’S PLAYERS' : 'ANNOUNCEMENT') + '</div>' +
        '<div class="tc-text">' + linkify(m.text) + '</div>' +
        '<div class="tc-meta">' + esc(m.name || '') + ' · ' + esc(when(ms(m))) +
        '<span class="tc-acts"><button type="button" class="tc-like' + (iLike ? ' on' : '') + '" onclick="tcLike(\'' + esc(m.id) + '\')">👍' + (likes.length ? ' ' + likes.length : '') + '</button>' +
        (canDel ? '<button type="button" class="tc-del" onclick="tcDel(\'' + esc(m.id) + '\')">Delete</button>' : '') + '</span></div></div>';
    }
    return '<div class="tc-row' + (mine ? ' mine' : '') + '" id="m-' + esc(m.id) + '">' +
      '<div class="tc-bub">' + (mine ? '' : '<b class="tc-name">' + esc(m.name || 'Member') + '</b>') + '<div class="tc-text">' + linkify(m.text) + '</div></div>' +
      '<div class="tc-meta">' + esc(when(ms(m))) +
      '<span class="tc-acts"><button type="button" class="tc-like' + (iLike ? ' on' : '') + '" onclick="tcLike(\'' + esc(m.id) + '\')">👍' + (likes.length ? ' ' + likes.length : '') + '</button>' +
      (canDel ? '<button type="button" class="tc-del" onclick="tcDel(\'' + esc(m.id) + '\')">Delete</button>' : '') + '</span></div></div>';
  }

  /** The Team tab. */
  function page(name) {
    var list = visible(name);
    var html = '<div class="tc-head"><div><div class="tc-kicker">WEDNESDAY NIGHT SCRAMBLE</div><h1>Team</h1></div>' +
      '<div class="tc-sub">Messages for the whole league</div></div>';
    html += homeScreenTip();
    if (!loaded) html += '<div class="mv-empty">Loading messages…</div>';
    else if (error) html += '<div class="mv-empty">' + esc(error) + '</div>';
    else if (!list.length) html += '<div class="mv-empty">No messages yet. Say hi, ask who has an open spot, or post a score from last week.</div>';
    else {
      // The newest announcement is pinned at the top while it's fresh.
      var pin = list.slice().reverse().find(function (m) { return m.kind === 'announce' && Date.now() - ms(m) < BANNER_MS; });
      if (pin) html += '<div class="tc-pin">' + bubble(pin, name) + '</div>';
      var day = '';
      html += '<div class="tc-list">' + list.map(function (m) {
        var d = new Date(ms(m)).toDateString(), sep = '';
        if (d !== day) { day = d; sep = '<div class="tc-day">' + esc(new Date(ms(m)).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })) + '</div>'; }
        return sep + bubble(m, name);
      }).join('') + '</div>';
    }
    // Composer
    var who = name || (window.WNSAuth && WNSAuth.name) || '';
    html += '<div class="tc-compose">' +
      (isOwner() ? '<div class="tc-opts"><label><input type="checkbox" ' + (announce ? 'checked ' : '') + 'onchange="tcOpt(\'announce\',this.checked)"> 📣 Announcement</label>' +
        (announce ? '<label><input type="checkbox" ' + (toWeek ? 'checked ' : '') + 'onchange="tcOpt(\'week\',this.checked)"> Only this week’s players</label>' : '') + '</div>' : '') +
      '<div class="tc-box"><textarea id="tc-input" rows="1" maxlength="1000" placeholder="' + (announce ? 'Announcement to the league…' : 'Message the league' + (who ? ' as ' + esc(String(who).split(' ')[0]) : '') + '…') + '" oninput="tcDraft(this)">' + esc(draft) + '</textarea>' +
      '<button type="button" class="tc-send" onclick="tcSend()"' + (sending ? ' disabled' : '') + '>' + (sending ? '…' : 'Send') + '</button></div></div>';
    return '<div class="tc">' + html + '</div>';
  }

  // Phone notifications are next. Until then, the home-screen icon is the quickest way back in.
  function homeScreenTip() {
    if (store.get('wns-chat-tip') === 'off') return '';
    var standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (standalone) return '';
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    return '<div class="tc-tip"><b>📲 Put the league on your home screen</b><span>' +
      (ios ? 'In Safari tap Share (the square with the arrow), then “Add to Home Screen”.' : 'In Chrome tap ⋮, then “Add to Home screen”.') +
      ' Phone alerts for new messages are coming, and they need the app on your home screen.</span>' +
      '<button type="button" onclick="tcTipOff()">Got it</button></div>';
  }

  /** My Wednesday banner: the newest announcement for 2 days. */
  function banner(name) {
    var a = visible(name).slice().reverse().find(function (m) { return m.kind === 'announce' && Date.now() - ms(m) < BANNER_MS; });
    if (!a) return '';
    return '<button type="button" class="tc-banner" onclick="mvTab(\'team\')"><b>📣 ' + esc(a.name ? String(a.name).split(' ')[0] : 'League') + ':</b> ' + esc(String(a.text).slice(0, 160)) + (String(a.text).length > 160 ? '…' : '') + '<span>Open Team ›</span></button>';
  }

  function toBottom() {
    var b = document.querySelector('#mv .mv-body');
    if (b) b.scrollTop = b.scrollHeight;
  }

  /** After the member view draws the Team tab: keep typing where he was, and start at the newest. */
  function after(root, wasTyping) {
    var ta = root.querySelector('#tc-input');
    if (ta) {
      grow(ta);
      if (wasTyping) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* ignore */ } }
    }
  }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }

  window.tcDraft = function (ta) { draft = ta.value; grow(ta); };
  window.tcOpt = function (k, v) { if (k === 'announce') { announce = v; if (!v) toWeek = false; } else toWeek = v; redraw(); };
  window.tcTipOff = function () { store.set('wns-chat-tip', 'off'); redraw(); };
  window.tcSend = function () {
    var text = draft.trim();
    if (!text || sending) return;
    var name = (typeof window.mvMe === 'function' && window.mvMe()) || (window.WNSAuth && WNSAuth.name) || 'Member';
    if (announce && !confirm((toWeek ? 'Send this announcement to this week’s players?' : 'Send this announcement to the whole league?'))) return;
    sending = true; redraw();
    var doc = { text: text.slice(0, 1000), name: name, uid: myUid(), at: firebase.firestore.FieldValue.serverTimestamp(), kind: announce && isOwner() ? 'announce' : 'msg' };
    if (doc.kind === 'announce') { doc.to = toWeek ? 'week' : 'all'; try { doc.week = state.weekNum || null; } catch (e) { /* no week yet */ } }
    col().add(doc).then(function () {
      draft = ''; announce = false; toWeek = false; sending = false; redraw(); setTimeout(toBottom, 60);
    }, function (e) {
      sending = false; redraw();
      alert('Your message didn’t send. Check your signal and try again.' + (e && e.code ? ' (' + e.code + ')' : ''));
    });
  };
  window.tcLike = function (id) {
    var m = msgs.find(function (x) { return x.id === id; }); if (!m || !myUid()) return;
    var on = !(m.likes && m.likes[myUid()]);
    var upd = {}; upd['likes.' + myUid()] = on ? true : firebase.firestore.FieldValue.delete();
    col().doc(id).update(upd).catch(function (e) { console.warn('like', e); });
  };
  window.tcDel = function (id) {
    var m = msgs.find(function (x) { return x.id === id; }); if (!m) return;
    if (!(m.uid === myUid() || isOwner())) return;
    if (!confirm('Delete this message for everyone?')) return;
    col().doc(id).update({ deleted: true, deletedBy: myUid(), text: '' }).catch(function (e) { alert('Couldn’t delete it: ' + (e && e.message || e)); });
  };

  var css = '' +
    '.tc{padding-bottom:8px}' +
    '.tc-head{padding:calc(58px + env(safe-area-inset-top)) 20px 6px;background:linear-gradient(180deg,#14261c,#0f1d16)}' +
    '.tc-head h1{margin:2px 0 0;font-family:Georgia,"Times New Roman",serif;font-size:30px;font-weight:800;color:#fff}' +
    '.tc-kicker{font-size:11px;font-weight:800;letter-spacing:.14em;color:#e3c46c}.tc-sub{font-size:13px;color:#b9b29d;margin-top:2px}' +
    '.tc-tip{margin:10px 16px 0;padding:12px 14px;border-radius:14px;background:#1a2c22;border:1px solid #2c4636;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.45;color:#e9e3d2}' +
    '.tc-tip b{color:#e3c46c;font-size:14px}.tc-tip button{align-self:flex-end;border:0;background:none;color:#e3c46c;font:700 13px inherit;padding:4px;cursor:pointer}' +
    '.tc-list{display:flex;flex-direction:column;gap:10px;padding:10px 14px 0}' +
    '.tc-day{align-self:center;font-size:11px;font-weight:700;letter-spacing:.08em;color:#8d8a7c;margin:8px 0 0;text-transform:uppercase}' +
    '.tc-row{display:flex;flex-direction:column;align-items:flex-start;max-width:85%}.tc-row.mine{align-self:flex-end;align-items:flex-end}' +
    '.tc-bub{background:#1a2c22;border-radius:16px 16px 16px 4px;padding:9px 12px;font-size:15px;line-height:1.4;color:#f4efe2;word-wrap:break-word;overflow-wrap:anywhere}' +
    '.tc-row.mine .tc-bub{background:#c9a84c;color:#0f1d16;border-radius:16px 16px 4px 16px}' +
    '.tc-name{display:block;font-size:12px;color:#e3c46c;margin-bottom:2px}' +
    '.tc-text a{color:inherit;text-decoration:underline}' +
    '.tc-meta{display:flex;align-items:center;gap:8px;font-size:11px;color:#8d8a7c;margin-top:3px}' +
    '.tc-acts{display:inline-flex;gap:4px}.tc-like,.tc-del{border:0;background:none;color:#a9a593;font:600 12px inherit;padding:4px 6px;min-height:28px;border-radius:8px;cursor:pointer}' +
    '.tc-like.on{background:#2d4a3a;color:#e3c46c}.tc-del{color:#c98a7c}' +
    '.tc-ann{align-self:stretch;background:#f7f2e6;color:#1b2a21;border-radius:16px;padding:12px 14px;border-left:5px solid #c9a84c}' +
    '.tc-ann .tc-meta{color:#6a6a5c}.tc-ann .tc-like,.tc-ann .tc-del{color:#4a5848}.tc-ann .tc-like.on{background:#ece4cf;color:#7a5c12}' +
    '.tc-annhead{font-size:11px;font-weight:800;letter-spacing:.12em;color:#7a5c12;margin-bottom:4px}.tc-ann .tc-text{font-size:16px;line-height:1.45;font-weight:600}' +
    '.tc-pin{padding:10px 14px 0}.tc-pin .tc-ann{box-shadow:0 6px 18px rgba(0,0,0,.3)}' +
    '.tc-compose{position:sticky;bottom:0;margin-top:14px;padding:10px 12px;background:#0b1611;border-top:1px solid #22372c}' +
    '.tc-opts{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:#e9e3d2;margin:0 2px 8px}.tc-opts label{display:flex;align-items:center;gap:6px}' +
    '.tc-box{display:flex;gap:8px;align-items:flex-end}' +
    '.tc-box textarea{flex:1;min-height:44px;max-height:140px;resize:none;border:1px solid #2c4636;border-radius:14px;background:#1a2c22;color:#f4efe2;font:16px/1.35 inherit;padding:11px 12px}' +
    '.tc-box textarea::placeholder{color:#8d8a7c}' +
    '.tc-send{min-height:44px;padding:0 16px;border:0;border-radius:14px;background:#c9a84c;color:#0f1d16;font:800 15px inherit;cursor:pointer}.tc-send:disabled{opacity:.6}' +
    '.tc-banner{display:block;width:calc(100% - 32px);margin:12px 16px 0;padding:12px 14px;border:0;border-radius:14px;background:#f7f2e6;color:#1b2a21;text-align:left;font:15px/1.4 inherit;border-left:5px solid #c9a84c;cursor:pointer}' +
    '.tc-banner span{display:block;margin-top:4px;font-size:13px;font-weight:700;color:#1f5a3f}' +
    '.mv-nav .tc-badge{position:absolute;top:0;right:calc(50% - 22px);min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e0574a;color:#fff;font:800 11px/18px inherit;font-style:normal}';

  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  window.WNSChat = {
    page: page,
    banner: banner,
    unread: unread,
    after: after,
    open: function (on) { var was = openNow; openNow = !!on; if (on) { markSeen(); if (!was) setTimeout(toBottom, 30); } },
    typing: function () { var a = document.activeElement; return !!(a && a.id === 'tc-input'); }
  };

  // Start listening once we know he's a member (reads are refused before that).
  function go() { if (window.WNSAuth && WNSAuth.member) listen(); }
  if (window.WNSAuth && WNSAuth.ready) WNSAuth.ready.then(go); else document.addEventListener('wns-auth', go);
})();
