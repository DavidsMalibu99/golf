/* Who still owes his 2027 league entry or Points Game (David, Dec 31, 2026), on the Commissioner's Field
   list. Sign-ups and their payments live in MSG Golf, so this asks its server (chatPush, actions fees and
   feePaid), which lets only the Commissioners (David, Karey, Clint) in. Marking cash here marks it on
   MSG Golf's Commissioner > Wednesday too, and the other way round. Players never see any of this.
   (c) 2026 Money Shots Golf. All rights reserved. */
(function (root) {
  'use strict';
  var digits = function (v) { return String(v || '').replace(/\D/g, ''); };
  var phone10 = function (v) { return digits(v).slice(-10); };
  var same = function (v) { return String(v || '').trim().toLowerCase().replace(/\s+/g, ' '); };

  /* fees = the server's list; members = the sign-in list [{id: '+1936…' or email, name, owner}];
     roster = [{name, ghin}]. A sign-up goes to its league name by mobile or email first (how he was
     approved), then GHIN #, then the same name. Returns { byName: {name: [sign-ups]}, unmatched: [] }. */
  function match(fees, members, roster) {
    var names = {}, byKey = {}, byGhin = {}, out = { byName: {}, unmatched: [] };
    roster.forEach(function (p) { names[same(p.name)] = p.name; if (digits(p.ghin)) byGhin[digits(p.ghin)] = p.name; });
    members.forEach(function (m) { var n = names[same(m.name)]; if (n) byKey[m.id.charAt(0) === '+' ? phone10(m.id) : same(m.id)] = n; });
    fees.forEach(function (f) {
      var n = (phone10(f.phone).length === 10 && byKey[phone10(f.phone)]) || (f.email && byKey[same(f.email)]) || (digits(f.ghin) && byGhin[digits(f.ghin)]) || names[same(f.name)];
      if (n) (out.byName[n] = out.byName[n] || []).push(f); else out.unmatched.push(f);
    });
    return out;
  }
  /* What he still owes, or null. Signed up twice and paid once: the second one isn't owed again. */
  function owes(list) {
    list = list || [];
    var paid = function (k) { return list.some(function (f) { return f.paid && f[k] > 0; }); };
    var open = list.filter(function (f) { return !f.paid && ((f.entry > 0 && !paid('entry')) || (f.points > 0 && !paid('points'))); });
    var f = open[0]; if (!f) return null;
    var e = paid('entry') ? 0 : f.entry, p = paid('points') ? 0 : f.points;
    return { id: f.id, amt: e + p, what: [e ? 'league entry $' + e : '', p ? 'Points Game $' + p : ''].filter(Boolean).join(' + '), card: f.card };
  }
  var api = { match: match, owes: owes };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var DEV = location.pathname.indexOf('/dev/') === 0;
  var FN = DEV ? 'https://us-central1-msg-golf-dev.cloudfunctions.net/chatPush'
               : 'https://us-central1-msg-dev-74f88.cloudfunctions.net/chatPush';
  var fees = null, members = [], roster = [], matched = { byName: {}, unmatched: [] }, justPaid = {}, trouble = '', busy = false, at = 0;

  function call(body) {
    var u = window.WNSAuth && WNSAuth.user;
    return (u ? u.getIdToken() : Promise.resolve('')).then(function (tok) {
      return fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(Object.assign({ app: 'wns' }, body)) });
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || ('code ' + r.status)); return j; }); });
  }
  function rematch() { matched = match(fees || [], members, roster); }

  api.load = function (force) {
    if (!isOwnerLogin() || busy || (!force && Date.now() - at < 60000)) return Promise.resolve();
    busy = true; at = Date.now();
    return Promise.all([call({ action: 'fees' }), db.collection('wnsMembers').get(), db.collection('wns2').doc('players').get()]).then(function (r) {
      fees = r[0].list || [];
      members = r[1].docs.map(function (d) { return Object.assign({}, d.data(), { id: d.id }); });
      roster = (r[2].exists && r[2].data().roster) || [];
      trouble = ''; rematch();
    }).catch(function (e) { console.log('league fees', e); trouble = e.message || String(e); })
      .then(function () { busy = false; paintPaid(); });
  };
  api.owing = function (names) {
    return names.map(function (n) { var o = owes(matched.byName[n]); return o && Object.assign({ name: n }, o); }).filter(Boolean);
  };
  api.tap = function (name) {
    var o = owes(matched.byName[name]), undo = !o && justPaid[name];
    if (!o && !undo) return;
    if (!confirm(undo ? 'Take back ' + name + '\u2019s $' + undo.amt + '? He\u2019ll show as owing his league fees again.'
      : 'Did ' + name + ' hand you $' + o.amt + ' cash?\n\n' + o.what + '\n\nThis is separate from the weekly $' + WEEKLY_BUYIN + '. It marks him paid on MSG Golf too.')) return;
    var id = undo ? undo.id : o.id;
    call({ action: 'feePaid', id: id, paid: !undo }).then(function (j) {
      fees = fees.map(function (f) { return f.id === id ? j.row : f; });
      if (undo) delete justPaid[name]; else justPaid[name] = o;
      rematch(); paintPaid();
    }).catch(function (e) { alert('That didn\u2019t save: ' + (e.message || e)); api.load(true); });
  };
  /* Called by paintPaid() in app.html after it draws the weekly $10 boxes. */
  api.paint = function () {
    document.querySelectorAll('#player-grid .player-card').forEach(function (card) {
      var box = card.querySelector('.paid-box'); if (!box) return;
      var name = box.dataset.paid, o = !box.hidden && owes(matched.byName[name]), done = !box.hidden && !o && justPaid[name];
      var b = card.querySelector('.fee-box');
      card.classList.toggle('has-fee', !!(o || done));
      if (!o && !done) { if (b) b.remove(); return; }
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'fee-box';
        b.onclick = function (e) { e.stopPropagation(); api.tap(name); };
        card.appendChild(b);
      }
      b.classList.toggle('on', !!done);
      b.textContent = o ? '☐ Owes $' + o.amt + ': ' + o.what + (o.card ? ' (card didn\u2019t go through)' : '') : '✓ League fees paid, $' + done.amt + ' cash. Undo';
    });
    var line = document.getElementById('paid-line'); if (!line) return;
    var inn = playingNames(), own = {}, html = '';
    if (trouble) html = '<div class="owe">League fees couldn\u2019t be checked (' + rosterEsc(trouble) + '). <button type="button" class="paid-back" onclick="WNSFees.load(true)">Try again</button></div>';
    else if (fees && inn.length) {
      members.forEach(function (m) { if (m.owner) own[same(m.name)] = 1; });
      var o2 = api.owing(inn), none = inn.filter(function (n) { return !matched.byName[n] && !own[same(n)]; });
      html = o2.length ? '<div class="owe">League fees still owed: ' + o2.map(function (x) { return rosterEsc(x.name) + ' $' + x.amt; }).join(', ') + '</div>' : '';
      if (none.length) html += '<div class="owe">No approved 2027 sign-up on file: ' + none.map(rosterEsc).join(', ') + '</div>';
      if (!html) html = '<div>League fees: everyone playing is paid up.</div>';
      if (matched.unmatched.length) html += '<div>Signed up, but not matched to a league name: ' + matched.unmatched.map(function (f) { return rosterEsc(f.name); }).join(', ') + '</div>';
    }
    if (html) line.insertAdjacentHTML('beforeend', html);
  };
  document.addEventListener('visibilitychange', function () { if (!document.hidden && fees) api.load(); });
  root.WNSFees = api;
  try { if (_paidStop) api.load(); } catch (e) { /* the page wasn't ready: watchPaid() loads it */ }
})(typeof window !== 'undefined' ? window : this);
