/* Sign-in for the Wednesday Night Scramble pages (Dec 4, 2026).
   Players sign in with their MSG Golf login. "Sign in with MSG Golf" opens
   msg-golf.com/#/scramble-signin/<this page> (msg-golf-dev.web.app for the /dev/ pages). Once signed
   in there, the MSG App checks he's a league member (MSG-App functions/wns-member.js) and sends him
   back here with a one-time sign-in in the address (#wnst=...), which this file uses and removes.
   He then stays signed in on that phone or computer.

   The league database only lets in members (claim wnsMember). David, Karey and Clint also get
   wnsOwner, which is what opens Admin (no PIN).

   Load order on a page: firebase-app-compat, firebase-firestore-compat, firebase-auth-compat, the
   script that calls firebase.initializeApp, then this file. Pages read window.WNSAuth:
     WNSAuth.ready  -> Promise, settles once we know who is signed in
     WNSAuth.member / WNSAuth.owner / WNSAuth.name / WNSAuth.signOut()
   and can listen for the "wns-auth" event on document.
   © 2026 Money Shots Golf. All rights reserved. */
(function () {
  var DEV = location.pathname.indexOf('/dev/') === 0;
  var MSG = DEV ? 'https://msg-golf-dev.web.app' : 'https://msg-golf.com';
  var page = location.pathname.replace(/^\/+/, '') || 'app.html';
  var auth = firebase.auth();

  var WNS = window.WNSAuth = {
    user: null, member: false, owner: false, name: '',
    signInUrl: MSG + '/#/scramble-signin/' + encodeURIComponent(page),
    signUpUrl: MSG + '/#/wednesday',
    signOut: function () { return auth.signOut().then(function () { location.reload(); }); }
  };

  // Coming back from msg-golf.com with a one-time sign-in: use it, take it out of the address, and
  // reload so the page loads everything signed in.
  var m = location.hash.match(/(?:^#|&)wnst=([^&]+)/);
  if (m) {
    var tok = decodeURIComponent(m[1]);
    var rest = location.hash.replace(/(?:^#|&)wnst=[^&]+/, '').replace(/^&/, '#');
    history.replaceState(null, '', location.pathname + location.search + (rest.length > 1 ? rest : ''));
    WNS.ready = auth.signInWithCustomToken(tok).then(function () { location.reload(); return new Promise(function () {}); },
      function (e) { console.warn('Scramble sign-in failed', e); return check(); });
  } else {
    WNS.ready = check();
  }

  function check() {
    return new Promise(function (res) { var stop = auth.onAuthStateChanged(function (u) { stop(); res(u); }); })
      .then(function (u) {
        if (!u) return null;
        return u.getIdTokenResult().then(function (t) {
          WNS.user = u; WNS.member = !!t.claims.wnsMember; WNS.owner = !!t.claims.wnsOwner; WNS.name = t.claims.wnsName || '';
          return u;
        });
      })
      .catch(function (e) { console.warn(e); return null; })
      .then(function () {
        var done = function () { if (WNS.member) showChip(); else showGate(); document.dispatchEvent(new Event('wns-auth')); };
        if (document.body) done(); else document.addEventListener('DOMContentLoaded', done);
        return WNS;
      });
  }

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function showGate() {
    var signedInNotMember = !!WNS.user;
    var d = document.createElement('div');
    d.id = 'wns-gate';
    d.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:#1c2b22;color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow:auto');
    d.innerHTML =
      '<div style="max-width:420px;width:100%;text-align:center">' +
        '<div style="font-size:13px;letter-spacing:.18em;color:#c9a84c;font-weight:700;margin-bottom:10px">MONEY SHOTS GOLF' + (DEV ? ' · DEV' : '') + '</div>' +
        '<h1 style="font-family:Georgia,serif;font-size:30px;line-height:1.15;margin:0 0 14px">Wednesday Night Scramble</h1>' +
        (signedInNotMember
          ? '<p style="font-size:16px;line-height:1.5;color:rgba(255,255,255,.9)">Your login isn’t on the Wednesday league list yet. Ask David, Karey or Clint to add you, or sign up below.</p>'
          : '<p style="font-size:16px;line-height:1.5;color:rgba(255,255,255,.9)">Members sign in with their <b>MSG Golf</b> login, the same one you use at msg-golf.com. No account yet? You can make one there in a minute with your phone number.</p>') +
        '<a href="' + esc(WNS.signInUrl) + '" style="display:block;margin:22px 0 12px;background:#c9a84c;color:#1c2b22;font-weight:800;font-size:18px;text-decoration:none;padding:14px 18px;border-radius:10px">' +
          (signedInNotMember ? 'Try a different login' : 'Sign in with MSG Golf') + '</a>' +
        '<a href="' + esc(WNS.signUpUrl) + '" style="display:block;border:2px solid #c9a84c;color:#c9a84c;font-weight:700;font-size:16px;text-decoration:none;padding:12px 18px;border-radius:10px">New to the league? Sign up</a>' +
        (signedInNotMember ? '<p style="margin-top:16px"><a href="#" id="wns-gate-out" style="color:rgba(255,255,255,.75)">Sign out</a></p>' : '') +
        '<p style="margin-top:22px"><a href="/" style="color:rgba(255,255,255,.6);font-size:14px">‹ Back to mvwns.com</a></p>' +
        '<p style="margin-top:18px;font-size:12px;color:rgba(255,255,255,.4)">© 2026 Money Shots Golf. All rights reserved.</p>' +
      '</div>';
    document.body.appendChild(d);
    var out = document.getElementById('wns-gate-out');
    if (out) out.onclick = function (e) { e.preventDefault(); WNS.signOut(); };
  }

  function showChip() {
    if (document.getElementById('wns-who')) return;
    var p = document.createElement('div');
    p.id = 'wns-who';
    p.setAttribute('style', 'text-align:center;font:13px/1.6 system-ui,-apple-system,sans-serif;color:#777;padding:14px 8px 90px');
    p.innerHTML = 'Signed in as <b>' + esc(WNS.name || 'a member') + '</b>' + (WNS.owner ? ' · Admin' : '') +
      ' · <a href="#" id="wns-who-out" style="color:#2d6a4f">Sign out</a>';
    document.body.appendChild(p);
    document.getElementById('wns-who-out').onclick = function (e) { e.preventDefault(); WNS.signOut(); };
  }
})();
