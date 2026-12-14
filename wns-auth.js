/* Sign-in for the Wednesday Night Scramble pages (Dec 5, 2026: Scramble-only logins, David's
   option 2). Players sign in right here with a text code to their mobile number, or a link sent to
   their email. These logins belong to the Scramble only; they don't make anyone an MSG App member.

   Who gets in: a mobile number or email on the league list. The list is kept in wns2's sibling
   collection wnsMembers/{key} (key = "+19365551234" or "name@example.com"), written from
   Admin → 👥 Players and by the MSG App when an owner approves a Wednesday sign-up. David, Karey and
   Clint's entries carry owner: true, which opens Admin (no PIN). The database rules
   (tools/wns-firestore.rules) check the same list.

   Load order on a page: firebase-app-compat, firebase-firestore-compat, firebase-auth-compat, the
   script that calls firebase.initializeApp, then this file. Pages read window.WNSAuth:
     WNSAuth.ready  -> Promise, settles once we know who is signed in
     WNSAuth.member / WNSAuth.owner / WNSAuth.name / WNSAuth.signOut()
   and can listen for the "wns-auth" event on document.
   © 2026 Money Shots Golf. All rights reserved. */
(function () {
  var DEV = location.pathname.indexOf('/dev/') === 0;
  var auth = firebase.auth();
  var fdb = firebase.firestore();
  var SIGNUP = 'https://msg-golf.com/#/wednesday';
  var WNS = window.WNSAuth = {
    user: null, member: false, owner: false, name: '',
    signOut: function () { return auth.signOut().then(function () { location.reload(); }); }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  /** "(936) 555-1234" -> "+19365551234" (US numbers; a number typed with + is kept as typed). */
  var e164 = function (v) {
    var t = String(v || '').trim();
    var d = t.replace(/\D/g, '');
    if (t.charAt(0) === '+') return d.length >= 10 ? '+' + d : '';
    if (d.length === 10) return '+1' + d;
    if (d.length === 11 && d.charAt(0) === '1') return '+' + d;
    return '';
  };
  WNS.e164 = e164;

  // Coming back from an emailed sign-in link.
  var linkDone = Promise.resolve();
  if (auth.isSignInWithEmailLink(location.href)) {
    var em = null;
    try { em = localStorage.getItem('wns-email'); } catch (e) { /* storage blocked */ }
    if (!em) em = window.prompt('To finish signing in, type the email address the link was sent to:');
    linkDone = auth.signInWithEmailLink(String(em || '').trim(), location.href)
      .then(function () {
        try { localStorage.removeItem('wns-email'); } catch (e) { /* ignore */ }
        location.replace(location.pathname); // drop the link's codes from the address and load signed in
        return new Promise(function () {});
      }, function (e) { console.warn('Email sign-in failed', e); WNS.linkError = e; });
  }

  WNS.ready = linkDone
    .then(function () { return new Promise(function (res) { var stop = auth.onAuthStateChanged(function (u) { stop(); res(u); }); }); })
    .then(function (u) {
      if (!u) return null;
      WNS.user = u;
      var keys = [];
      if (u.phoneNumber) keys.push(u.phoneNumber);
      if (u.email && u.emailVerified) keys.push(u.email.toLowerCase());
      return Promise.all(keys.map(function (k) { return fdb.collection('wnsMembers').doc(k).get().then(function (s) { return s.exists ? s.data() : null; }, function () { return null; }); }))
        .then(function (docs) {
          docs.forEach(function (d) {
            if (!d) return;
            WNS.member = true;
            if (d.owner === true) { WNS.owner = true; try { if (window.msgCount) window.msgCount.off(); } catch (e) {} } // owners aren't counted in Admin → Visitors
            if (d.name && !WNS.name) WNS.name = d.name;
            if (d.playerId && !WNS.playerId) WNS.playerId = d.playerId;
          });
          if (!WNS.name) WNS.name = u.displayName || u.phoneNumber || u.email || '';
          if (WNS.member) markSeen(u);
          return u;
        });
    })
    .catch(function (e) { console.warn(e); return null; })
    .then(function () {
      var done = function () { if (WNS.member) showChip(); else showGate(); document.dispatchEvent(new Event('wns-auth')); };
      if (document.body) done(); else document.addEventListener('DOMContentLoaded', done);
      return WNS;
    });

  // Last seen (Dec 14, 2026): once a day per phone, note that this login opened the app, for the
  // "Last seen" column in Commissioner → 👥 Players. wns2/seen/logins/{uid} = { playerId, name,
  // at, days } (days = how many days he has opened it). Members may write under wns2 (league rules).
  function markSeen(u) {
    try {
      var day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
      var k = 'wns.seenDay.' + u.uid;
      if (localStorage.getItem(k) === day) return;
      fdb.collection('wns2').doc('seen').collection('logins').doc(u.uid).set({
        playerId: WNS.playerId || '', name: WNS.name || '', owner: !!WNS.owner,
        at: firebase.firestore.FieldValue.serverTimestamp(),
        days: firebase.firestore.FieldValue.increment(1)
      }, { merge: true }).then(function () { try { localStorage.setItem(k, day); } catch (e) {} }, function (e) { console.warn('Last seen not saved', e); });
    } catch (e) { /* never break sign-in */ }
  }

  var S = {
    wrap: 'position:fixed;inset:0;z-index:2147483000;background:#1c2b22;color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow:auto',
    gold: 'display:block;width:100%;margin:14px 0 8px;background:#c9a84c;color:#1c2b22;font-weight:800;font-size:18px;border:0;padding:14px 18px;border-radius:10px;cursor:pointer',
    input: 'display:block;width:100%;box-sizing:border-box;font-size:20px;padding:12px 14px;border-radius:10px;border:2px solid #c9a84c;background:#fff;color:#111;text-align:center',
    link: 'background:none;border:0;color:#c9a84c;font-size:15px;text-decoration:underline;cursor:pointer;padding:6px'
  };

  function showGate() {
    var d = document.createElement('div');
    d.id = 'wns-gate';
    d.setAttribute('style', S.wrap);
    document.body.appendChild(d);
    var head = '<div style="font-size:13px;letter-spacing:.18em;color:#c9a84c;font-weight:700;margin-bottom:10px">MONEY SHOTS GOLF' + (DEV ? ' · DEV' : '') + '</div>' +
      '<h1 style="font-family:Georgia,serif;font-size:30px;line-height:1.15;margin:0 0 14px">Wednesday Night Scramble</h1>';
    var foot = '<p style="margin-top:22px"><a href="/" style="color:rgba(255,255,255,.6);font-size:14px">‹ Back to mvwns.com</a></p>' +
      '<p style="margin-top:14px;font-size:12px;color:rgba(255,255,255,.4)">© 2026 Money Shots Golf. All rights reserved.</p>';
    var box = function (html) { d.innerHTML = '<div style="max-width:400px;width:100%;text-align:center">' + head + html + foot + '</div>'; };
    var say = function (id, text, bad) { var el = document.getElementById(id); if (el) { el.textContent = text; el.style.color = bad ? '#ff9b8f' : 'rgba(255,255,255,.8)'; } };

    if (WNS.user) { // signed in, but not on the league list
      box('<p style="font-size:16px;line-height:1.5">You’re signed in as <b>' + esc(WNS.user.phoneNumber || WNS.user.email || 'someone') + '</b>, but that isn’t on the Wednesday league list yet.</p>' +
        '<p style="font-size:15px;line-height:1.5;color:rgba(255,255,255,.8)">Ask David, Karey or Clint to add your mobile number or email in the league list. New to the league? Sign up first.</p>' +
        '<a href="' + SIGNUP + '" style="' + S.gold + ';text-decoration:none">Sign up for the league</a>' +
        '<button type="button" id="wns-out" style="' + S.link + '">Sign in with a different number or email</button>');
      document.getElementById('wns-out').onclick = function () { WNS.signOut(); };
      return;
    }

    var phoneStep = function () {
      box('<p style="font-size:16px;line-height:1.5;color:rgba(255,255,255,.9)">Members sign in with the mobile number on the league list. We’ll text you a code.</p>' +
        '<input id="wns-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(936) 555-1234" style="' + S.input + '">' +
        '<button type="button" id="wns-send" style="' + S.gold + '">Text me a code</button>' +
        '<div id="wns-msg" style="min-height:20px;font-size:14px"></div>' +
        '<div id="wns-recaptcha"></div>' +
        '<button type="button" id="wns-use-email" style="' + S.link + '">Use my email instead</button><br>' +
        '<a href="' + SIGNUP + '" style="color:rgba(255,255,255,.75);font-size:14px">New to the league? Sign up</a>');
      var verifier = new firebase.auth.RecaptchaVerifier('wns-recaptcha', { size: 'invisible' });
      document.getElementById('wns-use-email').onclick = emailStep;
      var send = document.getElementById('wns-send');
      var go = function () {
        var num = e164(document.getElementById('wns-phone').value);
        if (!num) { say('wns-msg', 'Type your 10-digit mobile number.', true); return; }
        send.disabled = true; send.textContent = 'Sending…'; say('wns-msg', '');
        auth.signInWithPhoneNumber(num, verifier).then(function (conf) { codeStep(num, conf); }, function (e) {
          console.warn(e); send.disabled = false; send.textContent = 'Text me a code';
          say('wns-msg', e && e.code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes and try again.' : 'Couldn’t send the text. Check the number and try again.', true);
          try { verifier.render().then(function (id) { window.grecaptcha && grecaptcha.reset(id); }); } catch (x) { /* ignore */ }
        });
      };
      send.onclick = go;
      document.getElementById('wns-phone').onkeydown = function (e) { if (e.key === 'Enter') go(); };
      document.getElementById('wns-phone').focus();
    };

    var codeStep = function (num, conf) {
      box('<p style="font-size:16px;line-height:1.5">We texted a code to <b>' + esc(num) + '</b>. Type it here:</p>' +
        '<input id="wns-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" style="' + S.input + ';letter-spacing:.3em">' +
        '<button type="button" id="wns-ok" style="' + S.gold + '">Sign in</button>' +
        '<div id="wns-msg" style="min-height:20px;font-size:14px"></div>' +
        '<button type="button" id="wns-back" style="' + S.link + '">Use a different number</button>');
      document.getElementById('wns-back').onclick = function () { location.reload(); };
      var ok = document.getElementById('wns-ok');
      var go = function () {
        var code = document.getElementById('wns-code').value.replace(/\D/g, '');
        if (code.length < 6) { say('wns-msg', 'The code is 6 numbers.', true); return; }
        ok.disabled = true; ok.textContent = 'Checking…';
        conf.confirm(code).then(function () { location.reload(); }, function () {
          ok.disabled = false; ok.textContent = 'Sign in'; say('wns-msg', 'That code didn’t work. Check it and try again.', true);
        });
      };
      ok.onclick = go;
      document.getElementById('wns-code').onkeydown = function (e) { if (e.key === 'Enter') go(); };
      document.getElementById('wns-code').focus();
    };

    var emailStep = function () {
      box('<p style="font-size:16px;line-height:1.5;color:rgba(255,255,255,.9)">Type the email on the league list. We’ll email you a sign-in link; open it on this phone.</p>' +
        '<input id="wns-email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" style="' + S.input + '">' +
        '<button type="button" id="wns-send" style="' + S.gold + '">Email me a link</button>' +
        '<div id="wns-msg" style="min-height:20px;font-size:14px"></div>' +
        '<button type="button" id="wns-use-phone" style="' + S.link + '">Use my mobile number instead</button>');
      document.getElementById('wns-use-phone').onclick = phoneStep;
      var send = document.getElementById('wns-send');
      send.onclick = function () {
        var em = document.getElementById('wns-email').value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { say('wns-msg', 'Type your email address.', true); return; }
        send.disabled = true; send.textContent = 'Sending…';
        auth.sendSignInLinkToEmail(em, { url: location.origin + location.pathname, handleCodeInApp: true }).then(function () {
          try { localStorage.setItem('wns-email', em); } catch (e) { /* ignore */ }
          say('wns-msg', 'Sent. Open the email on this phone and tap the link. (Check junk mail if it isn’t there in a minute.)');
          send.textContent = 'Sent';
        }, function (e) { console.warn(e); send.disabled = false; send.textContent = 'Email me a link'; say('wns-msg', 'Couldn’t send the email. Try again, or use your mobile number.', true); });
      };
    };

    if (WNS.linkError) { emailStep(); say('wns-msg', 'That sign-in link didn’t work (it may have been used already). Send a new one.', true); }
    else phoneStep();
  }

  function showChip() {
    if (document.getElementById('wns-who')) return;
    var p = document.createElement('div');
    p.id = 'wns-who';
    p.setAttribute('style', 'text-align:center;font:13px/1.6 system-ui,-apple-system,sans-serif;color:#777;padding:14px 8px 90px');
    p.innerHTML = 'Signed in as <b>' + esc(WNS.name || 'a member') + '</b>' + (WNS.owner ? ' · Commissioner' : '') +
      ' · <a href="#" id="wns-who-out" style="color:#2d6a4f">Sign out</a>';
    document.body.appendChild(p);
    document.getElementById('wns-who-out').onclick = function (e) { e.preventDefault(); WNS.signOut(); };
  }
})();
