/* Wednesday Night Scramble: printed scorecards and the AI scorecard check (Dec 10, 2026).
   - Commissioner → 🖨 Print scorecards (Teams step, under the hole assignments): one card per group,
     two to a letter page with a cut line, the same half-sheet size as the Margaritaville tournament
     cards. One 9-hole grid with the holes in the order the group plays them from its starting hole.
   - After a group posts its 9th hole, its scoring screen offers 📷 Snap your signed scorecard
     (optional). The photo is saved with the round (wns2/round<season>/cards/w<week>-h<start>) and sent
     to the AI check on the MSG Golf server, which reads the card and lists any hole where the card and
     the app differ. It never changes a score.
   - Commissioner → Round → 📷 Scorecards: which groups need a look, the photo, the differences, and
     "Use the card's score" / "✅ Mark checked".
   Needs from app.html: db, SD, roundState, state, APP_HOLE_HISTORY, APP_DATA, NINES, HOLE_PARS,
   HOLE_HDCPS, HOLE_OFFSET, expandTeamLabel, getScoreGroups, _grpPlayOrder, _grpHoleState, saveTeamScore,
   showPage, WNSAuth.
   © 2026 Money Shots Golf. All rights reserved. */
(function () {
  var DEV = location.pathname.indexOf('/dev/') === 0;
  var FN = DEV ? 'https://us-central1-msg-golf-dev.cloudfunctions.net/wnsCheckCard'
               : 'https://us-central1-msg-dev-74f88.cloudfunctions.net/wnsCheckCard';
  var LOGO = 'img/msg-logo.png';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var isOwner = function () { return !!(window.WNSAuth && WNSAuth.owner); };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } };
  var playOrder = function (start) { var o = []; for (var i = 0; i < 9; i++) o.push(((start - 1 + i) % 9) + 1); return o; };
  var names = function (label) { return String(expandTeamLabel(label) || label).split(/\s*\+\s*/); };
  var cardsCol = function () { return SD('round').collection('cards'); };
  var cardId = function (wk, start) { return 'w' + wk + '-h' + start; };

  // ---------- print ----------
  function weekNow() { return parseInt((document.getElementById('holes-wk-label') || {}).textContent) || roundState.weekNum || state.weekNum; }
  function assignmentFor(wk) {
    var rows = document.querySelectorAll('#hole-list .hole-row');
    if (rows.length) return Array.prototype.map.call(rows, function (r) { return Array.prototype.map.call(r.querySelectorAll('.hole-team-badge'), function (b) { return b.dataset.team; }); });
    return Array.isArray(APP_HOLE_HISTORY[wk]) ? APP_HOLE_HISTORY[wk] : null;
  }
  window.wnsPrintScorecards = function () {
    var wk = weekNow(), asg = assignmentFor(wk);
    if (!asg || !asg.length) { alert('Assign holes first, then print the scorecards.'); return; }
    var off = HOLE_OFFSET, nineName = off ? 'Back 9' : 'Front 9';
    var date = (APP_DATA.weekDates && APP_DATA.weekDates[wk - 1]) || '';
    var L = 'ABC';
    var cards = asg.map(function (teams, h) {
      teams = (teams || []).filter(Boolean); if (!teams.length) return '';
      var start = h + 1, order = playOrder(start), rowH = teams.length > 2 ? '.62in' : '.85in';
      var tot = HOLE_PARS.reduce(function (a, p) { return a + p; }, 0);
      var head = '<tr class="hd"><th class="lab">HOLE</th>' + order.map(function (n) { return '<th><span class="c' + (n === start ? ' st' : '') + '">' + (n + off) + '</span></th>'; }).join('') +
        '<th class="tot">TOTAL</th><th class="tot">+/− PAR</th></tr>';
      var par = '<tr class="pr"><th class="lab">PAR</th>' + order.map(function (n) { return '<td>' + HOLE_PARS[n - 1] + '</td>'; }).join('') + '<td>' + tot + '</td><td></td></tr>';
      var si = '<tr class="si"><th class="lab">HANDICAP</th>' + order.map(function (n) { return '<td>' + HOLE_HDCPS[n - 1] + '</td>'; }).join('') + '<td></td><td></td></tr>';
      var rows = teams.map(function (t, i) { return '<tr class="tm" style="height:' + rowH + '"><th class="lab"><span class="pill">TEAM ' + L[i] + '</span></th>' + order.map(function () { return '<td></td>'; }).join('') + '<td></td><td></td></tr>'; }).join('');
      var nm = teams.map(function (t, i) { return '<span class="tn"><span class="pill">TEAM ' + L[i] + '</span> <b>' + esc(names(t).join(' & ')) + '</b></span>'; }).join('');
      return '<div class="scard2"><div class="hdr"><img class="l" src="' + LOGO + '" alt="">' +
        '<div class="mid"><div class="ev">Wednesday Night Scramble</div><div class="sub">Official Scorecard · Week ' + wk + (date ? ' · Wednesday ' + esc(date) : '') + '</div>' +
        '<div class="meta">The Golf Club at Margaritaville · ' + nineName + ' · 2-man scramble · Shotgun 5:30 PM · <b>Group ' + (h + 1) + '</b></div></div>' +
        '<div class="start"><div>START</div><b>#' + (start + off) + '</b></div></div>' +
        '<div class="names">' + nm + '</div>' +
        '<table class="sc2">' + head + par + si + rows + '</table>' +
        '<div class="foot"><div class="hio">⭐ <b>Hole-in-One!</b> Hole ____ Player ______________ Witness ______________</div>' +
        '<div class="sig"><span></span>TEAM A SIGNATURE</div><div class="sig"><span></span>TEAM B SIGNATURE</div></div>' +
        '<div class="tiny">Play the holes left to right from your starting hole · After your 9th hole, snap this signed card in the app (📷) · Powered by Money Shots Golf</div></div>';
    }).filter(Boolean);
    var pages = [];
    for (var i = 0; i < cards.length; i += 2) pages.push('<div class="scpage">' + cards[i] + (cards[i + 1] ? '<div class="cut">✂</div>' + cards[i + 1] : '') + '</div>');
    var box = document.getElementById('wns-print'); if (!box) { box = document.createElement('div'); box.id = 'wns-print'; document.body.appendChild(box); }
    box.innerHTML = '<style>' + PRINT_CSS + '</style>' + pages.join('');
    document.documentElement.classList.add('wns-printing');
    var done = function () { document.documentElement.classList.remove('wns-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    // wait for the logo so it prints
    var im = new Image(); im.onload = im.onerror = function () { setTimeout(function () { window.print(); setTimeout(done, 1500); }, 150); }; im.src = LOGO;
  };
  var PRINT_CSS =
    '#wns-print{display:none}' +
    '@media print{html.wns-printing body>*:not(#wns-print){display:none!important}html.wns-printing #wns-print{display:block!important}html.wns-printing body{background:#fff!important;padding:0!important;margin:0!important}}' +
    '@page{size:letter;margin:.3in}' +
    '.scpage{break-after:page;page-break-after:always}.scpage:last-child{break-after:auto;page-break-after:auto}' +
    '.scard2{height:5.05in;box-sizing:border-box;padding:.06in .05in;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1c2b2b;background:#fff}' +
    '.scard2 .hdr{display:flex;align-items:center;gap:.15in;border-bottom:2.5px solid #1f7a3f;padding-bottom:.05in}' +
    '.scard2 .hdr img{height:.7in;max-width:1.3in;object-fit:contain}' +
    '.scard2 .hdr .mid{flex:1;text-align:center}' +
    '.scard2 .ev{font-family:Georgia,"Times New Roman",serif;font-weight:700;font-size:20pt;color:#1f7a3f;line-height:1.05}' +
    '.scard2 .sub{font-family:Georgia,serif;font-weight:700;font-size:10pt;color:#b3202a;margin-top:1px}' +
    '.scard2 .meta{font-size:8pt;color:#444;margin-top:2px}' +
    '.scard2 .start{border:2px solid #c8961a;background:#f2c14e;border-radius:8px;text-align:center;padding:3px 8px;font-size:7pt;font-weight:700;letter-spacing:.06em;color:#1c2b2b}' +
    '.scard2 .start b{display:block;font-size:20pt;letter-spacing:0;line-height:1}' +
    '.scard2 .names{display:flex;flex-wrap:wrap;gap:3px 16px;margin:.07in 0 .05in;font-size:10pt;align-items:center}' +
    '.scard2 .pill{display:inline-block;background:#1f7a3f;color:#fff;font-weight:700;font-size:7pt;letter-spacing:.04em;border-radius:3px;padding:1px 5px;vertical-align:1px}' +
    '.scard2 .tn:nth-child(2) .pill{background:#2b6f80}.scard2 .tn:nth-child(3) .pill{background:#8a5a12}' +
    'table.sc2{width:100%;border-collapse:collapse;table-layout:fixed;margin:.04in 0 .07in;font-size:9pt}' +
    'table.sc2 th,table.sc2 td{border:1px solid #9fb8a8;text-align:center;padding:0;height:.26in}' +
    'table.sc2 th.lab{width:1.1in;text-align:left;padding-left:6px;background:#1c3a32;color:#fff;font-size:7.5pt;letter-spacing:.05em}' +
    'table.sc2 tr.tm th.lab{background:#fff}' +
    'table.sc2 tr.tm:nth-of-type(5) .pill{background:#2b6f80}table.sc2 tr.tm:nth-of-type(6) .pill{background:#8a5a12}' +
    'table.sc2 tr.hd th{background:#e8f2ec;height:.32in}table.sc2 tr.hd th.lab{background:#1f7a3f}' +
    'table.sc2 .c{display:inline-block;width:.25in;height:.25in;line-height:.22in;border:1.5px solid #1f7a3f;border-radius:50%;color:#1f7a3f;font-weight:700;font-size:10pt}' +
    'table.sc2 .c.st{background:#f2c14e;border-color:#c8961a;color:#1c2b2b}' +
    'table.sc2 th.tot,table.sc2 tr.hd th.tot{background:#1c3a32;color:#fff;font-size:7.5pt;width:.6in}' +
    'table.sc2 tr.pr td{color:#1f7a3f;font-weight:700;background:#f2f8f4;font-size:10pt}' +
    'table.sc2 tr.si td{color:#888;font-size:7.5pt}' +
    '.scard2 .foot{display:flex;align-items:flex-end;gap:.2in;margin-top:.04in}' +
    '.scard2 .hio{border:1.5px solid #e3b23c;background:#fff8e0;border-radius:12px;padding:3px 10px;font-size:7.5pt;color:#5a4a12;white-space:nowrap}' +
    '.scard2 .hio b{color:#b3202a}' +
    '.scard2 .sig{flex:1;font-size:6.5pt;color:#555;letter-spacing:.04em}.scard2 .sig span{display:block;border-bottom:1px solid #333;height:.2in;margin-bottom:2px}' +
    '.scard2 .tiny{text-align:center;font-size:6.5pt;color:#777;margin-top:4px}' +
    '.cut{height:.14in;border-top:1.5px dashed #888;margin:.03in 0;font-size:9pt;color:#888;line-height:0}';

  // ---------- the group's photo (scoring screen) ----------
  var pendingStart = null;
  function cam() {
    var i = document.getElementById('wns-card-cam');
    if (!i) {
      i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment');
      i.id = 'wns-card-cam'; i.style.display = 'none'; i.onchange = function () { picked(i); }; document.body.appendChild(i);
    }
    return i;
  }
  window.wnsSnapCard = function (start) { pendingStart = start; cam().click(); };
  var msgKey = function (wk, start) { return 'wns-cardmsg-' + cardId(wk, start); };

  /** HTML for under the scoring screen once the group has posted all 9 holes (called from renderGroupEntry). */
  window.wnsCardBox = function (g) {
    if (!g || !g.startHole) return '';
    var done = playOrder(g.startHole).every(function (h) { return _grpHoleState(g, h) === 'done'; });
    if (!done) return '';
    var wk = roundState.weekNum, msg = lsGet(msgKey(wk, g.startHole)) || '', sent = !!msg;
    return '<div class="wns-cardbox">' + (msg ? '<div class="wns-cardmsg">' + esc(msg) + '</div>' :
      '<div class="wns-cardmsg">🏁 All 9 holes posted. Sign your paper card and snap a photo of it (optional). The Commissioner only looks at cards that don\'t match.</div>') +
      '<button type="button" class="wns-cardbtn' + (sent ? ' ghost' : '') + '" onclick="wnsSnapCard(' + g.startHole + ')">📷 ' + (sent ? 'Retake the scorecard photo' : 'Snap your signed scorecard') + '</button></div>';
  };
  function refreshScoring() { try { if (typeof renderGroupEntry === 'function') renderGroupEntry(); } catch (e) { /* not on that screen */ } }

  // Big enough to read handwriting, small enough for one database record (same as the tournament site).
  function toPhoto(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var c = document.createElement('canvas'), x = c.getContext('2d'), out = '';
          var tries = [[1800, .72], [1600, .65], [1400, .6], [1200, .55], [1000, .5]];
          for (var k = 0; k < tries.length; k++) {
            var fit = Math.min(1, tries[k][0] / Math.max(im.naturalWidth, im.naturalHeight));
            c.width = Math.round(im.naturalWidth * fit); c.height = Math.round(im.naturalHeight * fit);
            x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
            out = c.toDataURL('image/jpeg', tries[k][1]);
            if (out.length < 850000) break;
          }
          URL.revokeObjectURL(url);
          out.length < 850000 ? ok({ img: out, w: c.width, h: c.height }) : no(new Error('That photo is too large. Try again a little farther from the card.'));
        } catch (e) { no(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error("Couldn't open that photo. Try again.")); };
      im.src = url;
    });
  }
  function groupFor(start) { var gs = getScoreGroups() || []; for (var i = 0; i < gs.length; i++) if (String(gs[i].startHole) === String(start)) return gs[i]; return null; }
  function who() { return (window.WNSAuth && WNSAuth.name) || 'player'; }

  function picked(input) {
    var f = input.files && input.files[0], start = pendingStart; input.value = ''; pendingStart = null;
    if (!f || !start) return;
    var wk = roundState.weekNum, g = groupFor(start); if (!g) return;
    var owner = isOwner() && !document.body.classList.contains('mv-on') && !document.body.classList.contains('mv-round');
    if (!owner) { lsSet(msgKey(wk, start), '📷 Photo sent. Checking it against your scores…'); refreshScoring(); }
    toPhoto(f).then(function (p) {
      var doc = { week: wk, start: start, group: g.num, img: p.img, w: p.w, h: p.h, time: Date.now(), by: who(), checked: false, checkedBy: '', ai: { status: 'running' } };
      CARDS[cardId(wk, start)] = doc; drawList(); if (VIEW === cardId(wk, start)) drawViewer();
      return cardsCol().doc(cardId(wk, start)).set(doc).then(function () { return runCheck(wk, start, p.img); });
    }).catch(function (e) {
      if (!owner) { lsSet(msgKey(wk, start), ''); refreshScoring(); }
      alert(e && e.message ? e.message : 'The photo did not save. Try again.');
    });
  }

  /** Sends the photo and the group's posted scores to the AI check and saves what it found on the card. */
  function runCheck(wk, start, img) {
    var g = groupFor(start), id = cardId(wk, start);
    if (!g) return Promise.resolve();
    img = img || (CARDS[id] && CARDS[id].img); if (!img) return Promise.resolve();
    var holes = playOrder(start), off = HOLE_OFFSET;
    var body = { img: img, week: wk, group: g.num, start: start + off, holes: holes.map(function (h) { return h + off; }),
      teams: g.teams.map(function (l) {
        var sc = {}, arr = roundState.scores[l] || [];
        holes.forEach(function (h) { var v = arr[h - 1]; sc[h + off] = (v === null || v === undefined || v === '') ? null : Number(v); });
        return { label: names(l).join(' & '), players: names(l), scores: sc };
      }) };
    if (CARDS[id]) { CARDS[id].ai = { status: 'running' }; drawList(); if (VIEW === id) drawViewer(); }
    var user = firebase.auth().currentUser;
    var p = user ? user.getIdToken() : Promise.reject(new Error('not signed in'));
    return p.then(function (tok) {
      return fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body) });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) return { status: 'error', note: String(j.error || ('HTTP ' + r.status)).slice(0, 200), time: Date.now() };
        return { status: j.status, diffs: (j.diffs || []).slice(0, 40).map(function (d) { return { team: d.team, label: d.label, hole: d.hole - off, card: d.card, app: d.app }; }),
          note: String(j.note || '').slice(0, 300), time: Date.now(), model: j.model || '' };
      });
    }, function (e) { return { status: 'error', note: String(e.message || e).slice(0, 200), time: Date.now() }; })
    .then(function (ai) {
      if (CARDS[id]) CARDS[id].ai = ai;
      drawList(); if (VIEW === id) drawViewer();
      var m = ai.status === 'match' ? '✅ Your scorecard matches the app. Thanks!'
        : ai.status === 'mismatch' ? '⚠️ The card and the app differ on ' + ai.diffs.length + ' score' + (ai.diffs.length === 1 ? '' : 's') + '. The Commissioner will take a look, nothing for you to do.'
        : ai.status === 'unreadable' ? "📷 Photo sent. We couldn't read it clearly, so the Commissioner will check it by eye. Retake it if it's blurry."
        : '📷 Photo sent to the Commissioner. Thanks!';
      lsSet(msgKey(wk, start), m); refreshScoring();
      return cardsCol().doc(id).update({ ai: ai }).catch(function (e) { console.warn('card ai save', e); });
    });
  }
  window.wnsRunCheck = function (id) { var c = CARDS[id]; if (c) runCheck(c.week, c.start); };

  // ---------- Commissioner: the scorecards list and viewer ----------
  var CARDS = {}, VIEW = null, unsub = null, watchedWk = null;
  function watch() {
    if (!isOwner()) return;
    var wk = roundState.weekNum;
    if (!wk || watchedWk === wk) return;
    if (unsub) unsub();
    watchedWk = wk; CARDS = {};
    unsub = cardsCol().where('week', '==', wk).onSnapshot(function (snap) {
      snap.docChanges().forEach(function (ch) {
        if (ch.type === 'removed') delete CARDS[ch.doc.id]; else CARDS[ch.doc.id] = ch.doc.data();
      });
      drawList(); if (VIEW) drawViewer();
    }, function (e) { console.warn('cards', e); });
  }
  function stateOf(g) {
    var c = CARDS[cardId(roundState.weekNum, g.startHole)];
    var done = g.startHole && playOrder(g.startHole).every(function (h) { return _grpHoleState(g, h) === 'done'; });
    if (!c) return done ? { k: 'nophoto', t: '📄 Finished, no photo', need: false } : { k: 'playing', t: 'Still playing', need: false };
    if (c.checked) return { k: 'checked', t: '✅ Checked by ' + String(c.checkedBy || 'Commissioner').split(' ')[0], need: false };
    var a = c.ai || {};
    if (a.status === 'match') return { k: 'match', t: '🤖 Matches the app', need: false };
    if (a.status === 'mismatch') return { k: 'mismatch', t: '⚠️ ' + a.diffs.length + ' difference' + (a.diffs.length === 1 ? '' : 's'), need: true };
    if (a.status === 'unreadable') return { k: 'unreadable', t: "🔍 Couldn't read it, check by eye", need: true };
    if (a.status === 'running') return { k: 'running', t: '⏳ Checking…', need: false };
    return { k: 'photo', t: '🟡 Photo saved, check by eye', need: true };
  }
  function ensureBox() {
    var box = document.getElementById('wns-cards');
    if (!box) {
      var page = document.getElementById('page-scorecard'); if (!page) return null;
      box = document.createElement('div'); box.id = 'wns-cards'; box.className = 'card cm-only';
      var board = document.getElementById('sc-live-board');
      if (board && board.nextSibling) page.insertBefore(box, board.nextSibling); else page.appendChild(box);
    }
    return box;
  }
  function drawList() {
    var box = ensureBox(); if (!box) return;
    var gs = roundState.active ? (getScoreGroups() || []).filter(function (g) { return g.startHole; }) : [];
    if (!isOwner() || !gs.length) { box.style.display = 'none'; return; }
    watch();
    box.style.display = '';
    var rows = gs.map(function (g) { return { g: g, st: stateOf(g) }; });
    var n = function (k) { return rows.filter(function (r) { return r.st.k === k; }).length; }, need = rows.filter(function (r) { return r.st.need; }).length;
    rows.sort(function (a, b) { return (b.st.need - a.st.need) || (a.g.num - b.g.num); });
    box.innerHTML = '<div class="card-title">📷 Scorecards</div>' +
      '<p class="wns-sum">' + (need ? '<b class="bad">' + need + ' need a look</b>' : '<b class="ok">Nothing needs a look</b>') + ' · ' + n('match') + ' matched · ' + n('checked') + ' checked · ' + n('playing') + ' still playing</p>' +
      rows.map(function (r) {
        var id = cardId(roundState.weekNum, r.g.startHole), c = CARDS[id];
        return '<div class="wns-crow' + (r.st.need ? ' need' : '') + '" onclick="wnsOpenCard(\'' + id + '\',' + r.g.startHole + ')">' +
          (c ? '<img src="' + c.img + '" alt="">' : '<span class="ph">📄</span>') +
          '<span class="tx"><b>Group ' + r.g.num + ' · Hole ' + (r.g.startHole + HOLE_OFFSET) + '</b><small>' + r.g.teams.map(function (l) { return esc(names(l).join(' & ')); }).join(' vs ') + '</small><em>' + r.st.t + '</em></span></div>';
      }).join('');
  }
  window.wnsCardsRefresh = drawList;
  window.wnsOpenCard = function (id, start) { VIEW = id; VIEW_START = start; drawViewer(); };
  var VIEW_START = null;
  window.wnsCloseCard = function () { VIEW = null; var o = document.getElementById('wns-cv'); if (o) o.remove(); };
  function drawViewer() {
    if (!VIEW) return;
    var c = CARDS[VIEW], start = c ? c.start : VIEW_START, g = groupFor(start);
    var o = document.getElementById('wns-cv');
    if (!o) { o = document.createElement('div'); o.id = 'wns-cv'; o.onclick = function (e) { if (e.target === o) wnsCloseCard(); }; document.body.appendChild(o); }
    var a = (c && c.ai) || {}, diffs = a.status === 'mismatch' ? (a.diffs || []) : [];
    var L = 'ABC', holes = playOrder(start), off = HOLE_OFFSET;
    var aiBox = !c ? '' : a.status === 'match' ? '<div class="ai ok">🤖 <b>The card matches the app.</b> ' + esc(a.note || '') + '</div>'
      : a.status === 'mismatch' ? '<div class="ai bad">⚠️ <b>' + diffs.length + ' difference' + (diffs.length === 1 ? '' : 's') + '</b> (outlined in red). Look at the photo to decide which is right.<ul>' +
          diffs.map(function (d, i) { return '<li>' + esc(d.label || 'Team ' + d.team) + ', hole ' + (d.hole + off) + ': card <b>' + (d.card == null ? 'blank' : d.card) + '</b>, app <b>' + (d.app == null ? 'blank' : d.app) + '</b>' +
            (d.card != null ? ' <button type="button" onclick="wnsUseCard(' + i + ')">Use the card\'s ' + d.card + '</button>' : '') + '</li>'; }).join('') + '</ul>' + (a.note ? '<div>' + esc(a.note) + '</div>' : '') + '</div>'
      : a.status === 'unreadable' ? '<div class="ai unk">🔍 <b>The AI couldn\'t read this card clearly.</b> ' + esc(a.note || '') + ' Check it by eye, or retake the photo.</div>'
      : a.status === 'running' ? '<div class="ai unk">⏳ Reading the card…</div>'
      : a.status === 'error' ? '<div class="ai unk">The AI check didn\'t run (' + esc(a.note || 'error') + '). Check by eye or tap Run the AI check.</div>'
      : '<div class="ai unk">No AI check yet.</div>';
    var table = !g ? '' : '<table class="cvt"><tr><th class="tl">Hole</th>' + holes.map(function (h) { return '<th>' + (h + off) + '</th>'; }).join('') + '<th>Tot</th></tr>' +
      '<tr class="par"><td class="tl">Par</td>' + holes.map(function (h) { return '<td>' + HOLE_PARS[h - 1] + '</td>'; }).join('') + '<td>' + HOLE_PARS.reduce(function (s, p) { return s + p; }, 0) + '</td></tr>' +
      g.teams.map(function (l, i) {
        var arr = roundState.scores[l] || [], tot = 0;
        return '<tr><td class="tl"><b>' + L[i] + '</b> ' + esc(names(l).join(' & ')) + '</td>' + holes.map(function (h) {
          var v = arr[h - 1]; if (v != null && v !== '') tot += Number(v);
          var d = diffs.find(function (x) { return x.hole === h && x.team === L[i]; });
          return '<td class="' + (d ? 'diff' : '') + '">' + (v == null || v === '' ? '·' : v) + (d ? '<small>card ' + (d.card == null ? '–' : d.card) + '</small>' : '') + '</td>';
        }).join('') + '<td><b>' + (tot || '') + '</b></td></tr>';
      }).join('') + '</table>';
    o.innerHTML = '<div class="box"><div class="top"><b>Group ' + (g ? g.num : '') + ' · starting hole ' + (start + off) + '</b><button type="button" onclick="wnsCloseCard()">✕</button></div>' +
      (c ? '<div class="photo" onclick="this.classList.toggle(\'zoom\')"><img src="' + c.img + '" alt="Scorecard photo"></div><p class="mut">Tap the photo to zoom. Sent by ' + esc(c.by || 'the group') + ' at ' + new Date(c.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (c.checked ? ' · ✅ checked by ' + esc(c.checkedBy || '') : '') + '</p>'
         : '<p class="mut">No photo from this group yet.</p>') +
      aiBox + '<div class="mut" style="margin-top:8px">Scores posted in the app</div>' + table +
      '<div class="btns"><button type="button" onclick="wnsSnapCard(' + start + ')">📷 ' + (c ? 'Retake' : 'Take') + ' photo</button>' +
      (c ? '<button type="button" class="pri" onclick="wnsMarkChecked(' + (!c.checked) + ')">' + (c.checked ? 'Undo check' : '✅ Mark checked') + '</button>' +
        '<button type="button" ' + (a.status === 'running' ? 'disabled' : '') + ' onclick="wnsRunCheck(\'' + VIEW + '\')">🤖 Run the AI check' + (a.status && a.status !== 'running' ? ' again' : '') + '</button>' +
        '<button type="button" onclick="wnsDeleteCard()">🗑 Delete photo</button>' : '') + '</div></div>';
  }
  window.wnsUseCard = function (i) {
    var c = CARDS[VIEW]; if (!c || !c.ai || !c.ai.diffs) return;
    var d = c.ai.diffs[i], g = groupFor(c.start); if (!d || !g) return;
    var label = g.teams['ABC'.indexOf(d.team)]; if (!label) return;
    if (!confirm('Change ' + names(label).join(' & ') + ' on hole ' + (d.hole + HOLE_OFFSET) + ' from ' + d.app + ' to ' + d.card + ' (the card)?')) return;
    roundState.scores[label] = (roundState.scores[label] || Array(9).fill(null)).slice();
    roundState.scores[label][d.hole - 1] = d.card;
    saveTeamScore(label);
    c.ai.diffs.splice(i, 1);
    if (!c.ai.diffs.length) c.ai.status = 'match';
    cardsCol().doc(VIEW).update({ ai: c.ai }).catch(function (e) { console.warn(e); });
    try { if (typeof renderLiveBoard === 'function') renderLiveBoard(); } catch (e) { /* ignore */ }
    drawViewer(); drawList();
  };
  window.wnsMarkChecked = function (on) {
    var c = CARDS[VIEW]; if (!c) return;
    c.checked = !!on; c.checkedBy = on ? who() : '';
    cardsCol().doc(VIEW).update({ checked: c.checked, checkedBy: c.checkedBy }).catch(function (e) { alert('Did not save: ' + (e.message || e)); });
    drawViewer(); drawList();
  };
  window.wnsDeleteCard = function () {
    if (!confirm('Delete this scorecard photo? Scores in the app are not affected.')) return;
    var id = VIEW; delete CARDS[id];
    cardsCol().doc(id).delete().catch(function (e) { console.warn(e); });
    drawViewer(); drawList();
  };

  // styles for the screen parts (dark Commissioner look and the player's scoring screen)
  var st = document.createElement('style');
  st.textContent =
    '.wns-cardbox{margin:12px 0 4px;padding:12px;border:1px solid #3b5a46;border-radius:12px;background:#183025}' +
    '.wns-cardmsg{font-size:14px;color:#e8e2cf;margin-bottom:10px;line-height:1.4}' +
    '.wns-cardbtn{width:100%;padding:13px;border-radius:10px;border:0;background:#d4af37;color:#14241b;font-weight:800;font-size:16px;cursor:pointer}' +
    '.wns-cardbtn.ghost{background:transparent;border:1.5px solid #d4af37;color:#d4af37}' +
    '#wns-cards .wns-sum{font-size:13px;margin:0 0 8px}#wns-cards .bad{color:#ff8a7a}#wns-cards .ok{color:#7fd39a}' +
    '.wns-crow{display:flex;gap:10px;align-items:center;padding:8px;border:1px solid #2e4a3a;border-radius:10px;margin-bottom:6px;cursor:pointer;background:#1a2e23}' +
    '.wns-crow.need{border-color:#d4af37;background:#2a2814}' +
    '.wns-crow img{width:54px;height:40px;object-fit:cover;border-radius:6px}.wns-crow .ph{width:54px;text-align:center;font-size:22px}' +
    '.wns-crow .tx{flex:1;min-width:0;font-size:14px;color:#f0ead6}.wns-crow small{display:block;color:#a9b5a8;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wns-crow em{display:block;font-style:normal;font-size:12px;color:#e8d28a}' +
    '#wns-cv{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:3100;display:flex;align-items:center;justify-content:center;padding:10px}' +
    '#wns-cv .box{background:#13241b;color:#f0ead6;border:1px solid #2e4a3a;border-radius:14px;max-width:760px;width:100%;max-height:94vh;overflow:auto;padding:14px;font-family:Inter,-apple-system,system-ui,sans-serif}' +
    '#wns-cv .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}#wns-cv .top button{background:none;border:0;color:#f0ead6;font-size:20px;cursor:pointer}' +
    '#wns-cv .photo{overflow:auto;border-radius:8px;background:#000;max-height:55vh}#wns-cv .photo img{display:block;width:100%;cursor:zoom-in}#wns-cv .photo.zoom img{width:220%;max-width:none;cursor:zoom-out}' +
    '#wns-cv .mut{font-size:12px;color:#a9b5a8;margin:4px 0}' +
    '#wns-cv .ai{border-radius:10px;padding:10px;font-size:13px;margin:8px 0;line-height:1.4}#wns-cv .ai.ok{background:#173a26;border:1px solid #2f7a4a}#wns-cv .ai.bad{background:#3a1f1a;border:1px solid #a4483a}#wns-cv .ai.unk{background:#2a2814;border:1px solid #8a7a3a}' +
    '#wns-cv .ai ul{margin:6px 0 0 18px;padding:0}#wns-cv .ai li{margin:4px 0}#wns-cv .ai li button{margin-left:6px;background:#d4af37;color:#14241b;border:0;border-radius:6px;padding:3px 8px;font-weight:700;cursor:pointer}' +
    '#wns-cv table.cvt{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px;margin:4px 0 10px}#wns-cv .cvt th,#wns-cv .cvt td{border:1px solid #2e4a3a;padding:4px 1px;text-align:center}' +
    '#wns-cv .cvt .tl{width:30%;text-align:left;padding-left:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#wns-cv .cvt tr.par td{color:#7fd39a;font-weight:700}' +
    '#wns-cv .cvt td.diff{outline:2px solid #ff6b5a;outline-offset:-2px;background:#4a2420;font-weight:800}#wns-cv .cvt td.diff small{display:block;font-size:9px;color:#ff9a8a}' +
    '#wns-cv .btns{display:flex;flex-wrap:wrap;gap:8px}#wns-cv .btns button{flex:1 1 45%;padding:10px;border-radius:9px;border:1px solid #d4af37;background:transparent;color:#d4af37;font-weight:700;cursor:pointer}#wns-cv .btns button.pri{background:#d4af37;color:#14241b}';
  document.head.appendChild(st);

  // keep the Commissioner list current as scores come in
  setInterval(function () { if (isOwner() && roundState.active) drawList(); }, 15000);
  document.addEventListener('wns-auth', function () { setTimeout(drawList, 500); });
})();
