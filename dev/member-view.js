/* Member view for the Wednesday Night Scramble (dev copy first, Dec 5, 2026).
   League members get a simple phone screen with five tabs: My Wednesday, Live, This Week,
   Season and Rules. The Roster tab (and the rest of the old screens) is for the Admins.
   David, Karey and Clint open it with the 📱 Member view button and can pick any player
   with "View as" to see what that player sees.
   It reads the same data the main page loads (state, roundState, APP_DATA, resultsData and
   the hole assignments) and signs a player in or out with the main page's own functions,
   so nothing about how the league is run changes. Loaded after the main script in app.html. */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  };
  var isOwner = function () { return !!(window.WNSAuth && WNSAuth.owner); };
  var tab = store.get('wns-mv-tab') || 'home';
  var viewAs = null; store.set('wns-mv-as', null); // clears a pick saved by older versions
  var openTeam = null;
  var ready = false;

  // ---------- who is this ----------
  function allNames() {
    var names = APP_DATA.roster.map(function (p) { return p.name; });
    Object.keys(state.playing || {}).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    return names;
  }
  function me() {
    var names = allNames();
    if (isOwner() && viewAs && names.indexOf(viewAs) >= 0) return viewAs;
    var mine = String((window.WNSAuth && WNSAuth.name) || '').trim().toLowerCase();
    for (var i = 0; i < names.length; i++) if (names[i].toLowerCase() === mine) return names[i];
    return null;
  }
  var last = function (n) { return String(n).split(' ').pop(); };
  var first = function (n) { return String(n).split(' ')[0]; };
  var initials = function (n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); };
  var fmt = function (d) { return d === 0 ? 'E' : d > 0 ? '+' + d : '−' + Math.abs(d); };

  // ---------- this week's facts ----------
  function wk() { return state.weekNum || 1; }
  function teamsMade() { return !!(state.teamNames && state.teamsWeek === wk()); }
  function myPair(name) {
    var pairs = APP_DATA.pairingHistory[wk()] || APP_DATA.pairingHistory[String(wk())] || [];
    for (var i = 0; i < pairs.length; i++) if (pairs[i].indexOf(name) >= 0) return pairs[i];
    return null;
  }
  function labelNames(label) { try { return teamLabelToNames(label); } catch (e) { return [label]; } }
  function myLabel(name) {
    var labels = Object.keys(roundState.scores || {});
    for (var i = 0; i < labels.length; i++) if (labelNames(labels[i]).indexOf(name) >= 0) return labels[i];
    var p = myPair(name);
    if (!p) return null;
    return p.length === 2 ? last(p[0]) + ' + ' + last(p[1]) : last(p[0]);
  }
  // Slot 1-9 the team starts on (from the hole assignment), or null.
  function startSlot(label, week) {
    var h = APP_HOLE_HISTORY[week || wk()];
    if (!Array.isArray(h) || !label) return null;
    var parts = label.replace(/^⛳\s*/, '').replace(/\s*\(solo\)$/, '').split(' + ');
    for (var i = 0; i < h.length; i++) {
      var teams = h[i] || [];
      for (var j = 0; j < teams.length; j++) {
        var t = teams[j];
        if (t === label || parts.every(function (p) { return t.indexOf(p) >= 0; })) return i + 1;
      }
    }
    return null;
  }
  var holeNo = function (slot) { return slot + (HOLE_OFFSET || 0); };
  // The other team(s) starting on the same hole: the rest of the foursome (David, Dec 10, 2026: often one
  // team keeps score in the app and the other on the paper card, so players need to see who's with them).
  function groupMates(label, week) {
    var h = APP_HOLE_HISTORY[week || wk()], s = startSlot(label, week);
    if (!Array.isArray(h) || !s) return [];
    var parts = label.replace(/^⛳\s*/, '').replace(/\s*\(solo\)$/, '').split(' + ');
    return (h[s - 1] || []).filter(function (t) {
      return !(t === label || parts.every(function (p) { return t.indexOf(p) >= 0; }));
    }).map(function (t) { return (typeof expandTeamLabel === 'function' ? expandTeamLabel(t) : t).replace(/ \+ /g, ' & '); });
  }
  function groupLine(label) {
    var mates = groupMates(label), s = startSlot(label);
    var parts = [];
    if (mates.length) parts.push('Playing with <b>' + esc(mates.join(', ')) + '</b>');
    if (s) parts.push('started on hole ' + holeNo(s));
    return parts.length ? '<div class="mv-group">' + parts.join(' · ') + '</div>' : '';
  }
  function teamHcp(names) { var t = 0; names.forEach(function (n) { var h = Number(getHcp(n)); if (!isNaN(h)) t += h; }); return Math.round(t); }

  // Every team in the live round, best first, with place, thru and the hole they are on now.
  function liveTeams() {
    var ranked = getRankedTeams();
    var playedLabels = ranked.map(function (t) { return t.label; });
    Object.keys(roundState.scores || {}).forEach(function (label) {
      if (playedLabels.indexOf(label) < 0) ranked.push({ label: label, scores: roundState.scores[label], holesPlayed: 0, diff: 0, notStarted: true });
    });
    var placeOf = {};
    ranked.forEach(function (t, i) {
      if (t.notStarted) { t.pos = '–'; return; }
      var k = String(t.diff);
      if (placeOf[k] === undefined) placeOf[k] = i + 1;
      t.place = placeOf[k];
    });
    ranked.forEach(function (t) {
      if (t.notStarted) return;
      var tied = ranked.filter(function (x) { return !x.notStarted && x.diff === t.diff; }).length > 1;
      t.pos = (tied ? 'T' : '') + t.place;
    });
    ranked.forEach(function (t) {
      var s = startSlot(t.label, roundState.weekNum || wk());
      t.start = s;
      if (t.holesPlayed >= 9) t.where = 'Finished';
      else if (s) t.where = 'On hole ' + holeNo(((s - 1 + t.holesPlayed) % 9) + 1);
      else t.where = '';
      t.names = expandTeamLabel(t.label).replace(/ \+ /g, ' & ');
    });
    return ranked;
  }

  function weekResult(name, idx) {
    var d = resultsData[idx];
    if (!d) return null;
    var place = (d.first || []).indexOf(name) >= 0 ? 1 : (d.second || []).indexOf(name) >= 0 ? 2 : (d.third || []).indexOf(name) >= 0 ? 3 : (d.played || []).indexOf(name) >= 0 ? 0 : -1;
    if (place < 0) return null;
    var count = [].concat(d.first || [], d.second || [], d.third || [], d.played || []).length;
    return { place: place, won: place ? calcPayout(count, place) : 0, pts: [1, 10, 6, 4][place] };
  }
  function season(name) {
    var yr = APP_DATA.yearly.slice().sort(function (a, b) { return b.pts - a.pts || a.name.localeCompare(b.name); });
    var y = APP_DATA.yearly.find(function (p) { return p.name === name; }) || { pts: 0 };
    var w = APP_DATA.weeklyPayout.find(function (p) { return p.name === name; }) || { total: 0, results: [] };
    var rank = yr.findIndex(function (p) { return p.name === name; }) + 1;
    var weeks = (w.results || []).filter(function (r) { return ['1', '2', '3', 'P'].indexOf(r) >= 0; }).length;
    return { pts: y.pts || 0, money: w.total || 0, rank: y.pts ? rank : null, weeks: weeks, table: yr };
  }
  var ord = function (n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

  // ---------- pieces ----------
  var ICON = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    live: '<path d="M6 21V3l12 5-12 5"/>',
    week: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.5 2.6 3.5 5.5"/>',
    season: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    rules: '<path d="M6 3h9l3 3v15H6z"/><path d="M9 10h6M9 14h6M9 18h4"/>',
    team: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    check: '<path d="M5 12l5 5L20 7"/>'
  };
  var svg = function (k, size, color) { return '<svg width="' + (size || 24) + '" height="' + (size || 24) + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>'; };
  var stat = function (big, small, dark) { return '<div class="mv-stat' + (dark ? ' dark' : '') + '"><b>' + big + '</b><span>' + small + '</span></div>'; };
  var row = function (tabId, icon, title, sub) { return '<button type="button" class="mv-link" onclick="mvTab(\'' + tabId + '\')">' + svg(icon, 22, '#c9a84c') + '<span class="t"><b>' + title + '</b><span>' + sub + '</span></span>' + svg('chev', 18, '#b9b29d') + '</button>'; };

  function countdown() {
    var locked = isSignupLocked();
    var target = locked ? getNextWednesday530() : getNextWednesday530(12, 0);
    var ms = Math.max(0, target - target._cst);
    var d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000);
    return '<div class="mv-head"><span>' + (locked ? 'TEE TIME IN' : 'SIGN-UPS CLOSE IN') + '</span><span class="sub">' + playingNames().length + ' in' + ((state.waitlist || []).length ? ' · ' + state.waitlist.length + ' waiting' : '') + '</span></div>' +
      '<div class="mv-grid3">' + stat(d, d === 1 ? 'day' : 'days', true) + stat(h, h === 1 ? 'hour' : 'hours', true) + stat(m, 'min', true) + '</div>';
  }

  function cardSignup(name) {
    var t = ctNow(), locked = isSignupLocked(), closed = t.day === 'Wednesday' && t.mins >= LIVE_MINS;
    var inNow = !!state.playing[name], wlPos = (state.waitlist || []).indexOf(name);
    var h = countdown();
    if (closed) {
      return '<div class="mv-head"><span>TONIGHT</span></div><div class="mv-big">' + (inNow ? 'You’re playing tonight' : 'You’re not playing tonight') + '</div>' +
        '<div class="mv-note">Sign-ups for tonight are closed. Follow the round on the Live tab.</div>' +
        '<button type="button" class="mv-btn" onclick="mvTab(\'live\')">See the leaderboard</button>';
    }
    if (inNow) {
      h += '<div class="mv-in">' + svg('check', 22) + ' You’re in</div>' +
        '<button type="button" class="mv-textbtn" onclick="mvSignup(\'drop\')">Can’t make it? Drop out</button>';
    } else if (wlPos >= 0) {
      h += '<div class="mv-in wait">#' + (wlPos + 1) + ' on the wait list</div>' +
        '<div class="mv-note">You move in automatically if a spot opens.</div>' +
        '<button type="button" class="mv-textbtn" onclick="mvSignup(\'unwait\')">Take me off the wait list</button>';
    } else if (locked) {
      h += '<button type="button" class="mv-btn" onclick="mvSignup(\'wait\')">Join the wait list</button>' +
        '<div class="mv-note">Sign-ups closed at noon. Teams are posted by 4:00 PM.</div>';
    } else {
      h += '<button type="button" class="mv-btn" onclick="mvSignup(\'in\')">I’m in this Wednesday</button>' +
        '<div class="mv-note">Sign-ups close at noon Wednesday. Teams are posted by 4:00 PM.</div>';
    }
    return h;
  }

  function cardTeams(name, pair, label) {
    var partner = pair.filter(function (n) { return n !== name; });
    var s = startSlot(label);
    var h = '<div class="mv-head"><span>' + (partner.length ? 'YOUR PARTNER' : 'YOU’RE PLAYING SOLO') + '</span></div>';
    if (partner.length) {
      var p = partner[0];
      h += '<div class="mv-who"><div class="mv-av">' + (window.MSGPhotos ? MSGPhotos.avatar(p, 56) : esc(initials(p))) + '</div><div><b>' + esc(p) + '</b><span>HCP ' + esc(getHcp(p)) + (hcTeeOf(p, 'wed') && typeof hcTeeChip === 'function' ? ' ' + hcTeeChip(hcTeeOf(p, 'wed')) : '') + '</span></div></div>';
    }
    h += '<div class="mv-grid3">' + stat(s ? holeNo(s) : '–', 'start hole') + stat(teamHcp(pair), 'team HCP') + stat('5:30', 'tee off') + '</div>';
    if (!s) h += '<div class="mv-note">Starting holes aren’t assigned yet.</div>';
    else h += groupLine(label);
    return h;
  }

  function cardPlaying(name, label) {
    var teams = liveTeams();
    var t = teams.find(function (x) { return x.label === label; }) || { scores: roundState.scores[label] || [], holesPlayed: 0, diff: 0, pos: '–' };
    var lead = teams.find(function (x) { return !x.notStarted; });
    var s = startSlot(label) || 1;
    var strip = '';
    for (var k = 0; k < 9; k++) {
      var slot = ((s - 1 + k) % 9) + 1, v = (t.scores || [])[slot - 1], par = HOLE_PARS[slot - 1];
      var cls = v == null ? (k === t.holesPlayed ? 'next' : 'todo') : v < par ? 'under' : v > par ? 'over' : '';
      strip += '<div class="mv-hole ' + cls + '">' + holeNo(slot) + '<b>' + (v == null ? '–' : v) + '</b></div>';
    }
    var started = t.holesPlayed > 0;
    var pair = myPair(name) || labelNames(label);
    return '<div class="mv-head"><span>YOUR TEAM · ' + (t.holesPlayed >= 9 ? 'FINISHED' : 'THRU ' + t.holesPlayed) + '</span>' +
      '<button type="button" class="mv-mini" onclick="mvTab(\'live\')">' + (started ? esc(ord(parseInt(String(t.pos).replace('T', ''), 10) || 0)) + ' of ' + teams.length + ' · ' : '') + 'Leaderboard ›</button></div>' +
      '<div class="mv-team">' + esc(pair.join(' & ')) + '</div>' + groupLine(label) +
      '<div class="mv-score"><b class="' + (t.diff < 0 ? 'under' : t.diff > 0 ? 'over' : '') + '">' + (started ? fmt(t.diff) : 'E') + '</b><span>to par' + (lead && lead.label !== label ? ' · leaders ' + fmt(lead.diff) : '') + '</span></div>' +
      '<div class="mv-strip">' + strip + '</div>' +
      (t.holesPlayed < 9 ? '<button type="button" class="mv-btn" onclick="mvScores()">Enter our scores</button>' : '');
  }

  function cardDone(name, r) {
    var se = season(name);
    var place = r.place ? ord(r.place) : 'Played';
    return '<div class="mv-head"><span>TONIGHT</span></div>' +
      '<div class="mv-who"><div class="mv-medal' + (r.place ? '' : ' sm') + '">' + place + '</div><div><b class="' + (r.won ? 'money' : '') + '">' + (r.won ? '+$' + r.won : r.place ? 'In the money' : 'Thanks for playing') + '</b><span>Week ' + wk() + ' results</span></div></div>' +
      '<div class="mv-grid2">' + stat('+' + r.pts, 'season points') + stat(se.rank ? ord(se.rank) : '–', 'in the standings') + '</div>';
  }

  // ---------- tabs ----------
  function pageHome(name) {
    var idx = wk() - 1, card;
    var r = weekResult(name, idx), label = myLabel(name), pair = myPair(name);
    if (r) card = cardDone(name, r);
    else if (roundState.active && label && roundState.scores[label]) card = cardPlaying(name, label);
    else if (teamsMade() && pair) card = cardTeams(name, pair, label);
    else card = cardSignup(name);
    var se = season(name);
    var wl = (state.waitlist || []).length;
    return '<div class="mv-hero big"><div class="mv-shade"></div><div class="mv-heroText"><div class="mv-date">Wednesday, ' + esc(APP_DATA.weekDates[idx] || '') + ' · Week ' + wk() + ' of 34</div><h1>Wednesday Night Scramble</h1></div></div>' +
      '<div class="mv-card">' + card + '</div>' +
      (chat() ? chat().banner(name) : '') +
      '<div class="mv-links">' +
      (roundState.active ? row('live', 'live', 'Live leaderboard', 'Every team, live as scores go in') : '') +
      row('week', 'week', 'This week’s field', playingNames().length + ' players' + (wl ? ' · ' + wl + ' on the wait list' : '')) +
      (chat() ? row('team', 'team', 'Team messages', (function () { var n = chat().unread(name); return n ? n + ' new message' + (n === 1 ? '' : 's') : 'Talk to the whole league'; })()) : '') +
      row('season', 'season', 'My season', se.rank ? ord(se.rank) + ' in points · ' + se.pts + ' pts · $' + se.money : 'No points yet this season') +
      '</div>';
  }

  // ---------- money on screen (Dec 17, 2026) ----------
  // Tonight's pot: what each place is worth with tonight's field (team share; partners split it).
  function cardPot() {
    var n = playingNames().length;
    if (n < 2 || typeof calcPayout !== 'function') return '';
    var places = [1, 2, 3].map(function (p) { return calcPayout(n, p) * 2; }).filter(function (v) { return v > 0; });
    var labels = ['1st team', '2nd team', '3rd team'];
    return '<div class="mv-card flat"><div class="mv-head"><span>TONIGHT’S POT</span></div>' +
      '<div class="mv-note" style="margin-bottom:8px">' + n + ' players × $10 = <b>$' + (n * 10) + '</b></div>' +
      '<div class="mv-grid' + (places.length === 3 ? '3' : places.length === 2 ? '2' : '2') + '">' + places.map(function (v, i) { return stat('$' + v, labels[i] + ' · $' + (v / 2) + ' each'); }).join('') + '</div>' +
      '<div class="mv-note">Changes as players sign up or drop.' + (n <= 10 ? ' 11 or more players pays 2nd too; 17 or more pays 3rd.' : n <= 16 ? ' 17 or more players pays 3rd too.' : '') + '</div></div>';
  }

  // Season awards: the Points Game pot, today's top 3 and where this player stands for the draw.
  var awardsAsked = false;
  function cardAwards(name) {
    if (typeof awardsPlan !== 'function') return '';
    if (!AWARDS) {
      if (!awardsAsked && typeof loadAwards === 'function') { awardsAsked = true; loadAwards().then(function () { render(); }, function () {}); }
      return '';
    }
    var a = awardsPlan();
    if (!a.pg.length) return '';
    var anyPts = a.pg.some(function (p) { return p.pts > 0; });
    var labels = ['1st', '2nd', '3rd'];
    var mine = a.pg.find(function (p) { return p.name === name; });
    var line;
    if (!name) line = '';
    else if (!mine) line = 'You’re not in the Points Game this season.';
    else if (a.top.some(function (p) { return p.name === name; }) && anyPts) line = 'You’re in the top 3 right now.';
    else if (!a.held) line = 'Play at least half of the Wednesdays to get into the Random Draw.';
    else if (a.hat.some(function (p) { return p.name === name; })) line = 'You’ve played ' + mine.weeks + ' of ' + a.held + ' Wednesdays. You’re in the Random Draw.';
    else line = 'You’ve played ' + mine.weeks + ' of ' + a.held + ' Wednesdays. Play ' + (a.need - mine.weeks) + ' more to get into the Random Draw.';
    return '<div class="mv-card flat"><div class="mv-head"><span>SEASON AWARDS · POINTS GAME</span></div>' +
      '<div class="mv-note" style="margin-bottom:8px">' + a.pg.length + ' players × $' + POINTS_GAME_FEE + ' = <b>$' + a.pot + '</b></div>' +
      '<div class="mv-list">' + [0, 1, 2].map(function (i) {
        var p = anyPts ? a.top[i] : null;
        return '<div class="mv-item' + (p && p.name === name ? ' me' : '') + '"><div class="h">' + labels[i] + '</div><div class="n"><b>' + (p ? esc(p.name) : '–') + '</b><span>' + (p ? p.pts + ' pts' : 'after week 1') + '</span></div><div class="hc"><b>$' + a.pay[i] + '</b></div></div>';
      }).join('') +
      '<div class="mv-item"><div class="h">🎲</div><div class="n"><b>' + (AWARDS.draw ? esc(AWARDS.draw.name) : 'Random Draw') + '</b><span>' + (AWARDS.draw ? 'drawn' : a.hat.length + ' in the draw so far') + '</span></div><div class="hc"><b>$' + a.pay[3] + '</b></div></div></div>' +
      (line ? '<div class="mv-note" style="margin-top:8px"><b>' + line + '</b></div>' : '') +
      '<div class="mv-note">Paid at the end of the season. Amounts change as the standings do.</div></div>';
  }

  function smallHero(title, kicker, right) {
    return '<div class="mv-hero"><div class="mv-shade"></div><div class="mv-heroText row"><div><div class="mv-kicker">' + kicker + '</div><h1>' + title + '</h1></div><div class="mv-right">' + (right || '') + '</div></div></div>';
  }

  // Classic board (David, Dec 10, 2026): he liked the classic live leaderboard, so it stays one tap away.
  var classicBoard = '<button type="button" class="mv-classic" onclick="mvShow(false,true);showPage(\'scorecard\')">Show the classic board</button>';
  function pageLive(name) {
    var label = name ? myLabel(name) : null;
    var dateTxt = (APP_DATA.weekDates[(roundState.weekNum || wk()) - 1] || '');
    if (!roundState.active) {
      return smallHero('Leaderboard', 'WEEK ' + wk(), '') + cardPot() + '<div class="mv-empty">No round is going right now.<br>Scores show here live once the round starts Wednesday at 5:30.</div>' + classicBoard;
    }
    var teams = liveTeams();
    var html = smallHero('Leaderboard', '<span class="mv-dot"></span>LIVE · ' + esc(dateTxt), teams.length + ' teams<br>' + esc(roundState.nine === 'back' ? 'Back 9' : 'Front 9'));
    html += cardPot();
    html += '<div class="mv-lbhead"><div>POS</div><div>TEAM</div><div class="r">SCORE</div><div class="r">THRU</div></div><div class="mv-lb">';
    teams.forEach(function (t) {
      var mine = t.label === label, open = openTeam === t.label;
      html += '<button type="button" class="mv-lbrow' + (mine ? ' me' : '') + '" onclick="mvOpen(' + esc(JSON.stringify(t.label)) + ')">' +
        '<div class="p">' + esc(t.pos) + '</div><div class="n"><b>' + esc(t.names) + '</b><span>' + esc(t.notStarted ? (t.start ? 'Starts on hole ' + holeNo(t.start) : 'Not started') : t.where) + '</span></div>' +
        '<div class="r s">' + (t.notStarted ? '–' : fmt(t.diff)) + '</div><div class="r">' + (t.holesPlayed >= 9 ? 'F' : t.holesPlayed) + '</div>';
      if (open) {
        var s = t.start || 1, strip = '';
        for (var k = 0; k < 9; k++) { var slot = ((s - 1 + k) % 9) + 1, v = (t.scores || [])[slot - 1]; strip += '<div class="mv-hole sm">' + holeNo(slot) + '<b>' + (v == null ? '–' : v) + '</b></div>'; }
        html += '<div class="mv-strip in">' + strip + '</div>';
      }
      html += '</button>';
    });
    html += '</div><div class="mv-note light">Tap a team to see their scores hole by hole. Updates by itself.</div>' + classicBoard;
    return html;
  }

  function pageWeek(name) {
    var html = smallHero('This Week', 'WEEK ' + wk() + ' · ' + esc(APP_DATA.weekDates[wk() - 1] || ''), playingNames().length + ' playing');
    html += cardPot();
    var pairs = APP_DATA.pairingHistory[wk()] || APP_DATA.pairingHistory[String(wk())] || [];
    if (teamsMade() && pairs.length) {
      var list = pairs.map(function (p) {
        var label = p.length === 2 ? last(p[0]) + ' + ' + last(p[1]) : last(p[0]);
        return { p: p, s: startSlot(label) };
      }).sort(function (a, b) { return (a.s || 99) - (b.s || 99); });
      html += '<div class="mv-sec">TEAMS</div><div class="mv-list">' + list.map(function (x) {
        var mine = name && x.p.indexOf(name) >= 0;
        return '<div class="mv-item' + (mine ? ' me' : '') + '"><div class="h">' + (x.s ? holeNo(x.s) : '–') + '<span>hole</span></div><div class="n"><b>' + esc(x.p.join(' & ')) + '</b><span>Team HCP ' + teamHcp(x.p) + '</span></div></div>';
      }).join('') + '</div>';
    } else {
      var names = playingNames().sort(function (a, b) { return a.localeCompare(b); });
      html += '<div class="mv-sec">SIGNED UP · ' + names.length + '</div>';
      html += names.length ? '<div class="mv-list">' + names.map(function (n) {
        return '<div class="mv-item' + (n === name ? ' me' : '') + '"><div class="n"><b>' + esc(n) + '</b></div><div class="hc">HCP ' + esc(getHcp(n)) + (typeof hcTeeChip === 'function' && typeof hcHasIndex === 'function' && hcHasIndex(n) ? hcTeeChip(hcTeeOf(n, 'wed')) : '') + '</div></div>';
      }).join('') + '</div>' : '<div class="mv-empty">Nobody has signed up yet. Be the first on My Wednesday.</div>';
      html += '<div class="mv-note light">Teams are posted here by 4:00 PM Wednesday.</div>';
    }
    var wl = state.waitlist || [];
    if (wl.length) html += '<div class="mv-sec">WAIT LIST</div><div class="mv-list">' + wl.map(function (n, i) { return '<div class="mv-item' + (n === name ? ' me' : '') + '"><div class="n"><b>' + (i + 1) + '. ' + esc(n) + '</b></div></div>'; }).join('') + '</div>';
    return html;
  }

  function pageSeason(name) {
    var se = season(name || '');
    var html = smallHero('Season', '2027 · MARCH–OCTOBER', '');
    if (name) html += '<div class="mv-card flat"><div class="mv-head"><span>' + esc(first(name).toUpperCase()) + '’S SEASON</span></div><div class="mv-grid3">' + stat(se.rank ? ord(se.rank) : '–', 'in points') + stat(se.pts, 'points') + stat('$' + se.money, 'won') + '</div><div class="mv-note">' + se.weeks + ' week' + (se.weeks === 1 ? '' : 's') + ' played · 10 points for 1st, 6 for 2nd, 4 for 3rd, 1 for playing</div></div>';
    html += cardAwards(name);
    var shown = se.table.filter(function (p) { return p.pts > 0; });
    html += '<div class="mv-sec">POINTS STANDINGS</div>';
    if (!shown.length) return html + '<div class="mv-empty">No results yet. The season starts Wednesday, March 10.</div>';
    var money = {}; APP_DATA.weeklyPayout.forEach(function (p) { money[p.name] = p.total || 0; });
    html += '<div class="mv-list">' + shown.map(function (p, i) {
      return '<div class="mv-item' + (p.name === name ? ' me' : '') + '"><div class="h">' + (i + 1) + '</div><div class="n"><b>' + esc(p.name) + '</b><span>$' + (money[p.name] || 0) + ' won</span></div><div class="hc"><b>' + p.pts + '</b> pts</div></div>';
    }).join('') + '</div>';
    return html;
  }

  function pageRules() {
    var r = function (t, b) { return '<div class="mv-rule"><b>' + t + '</b><span>' + b + '</span></div>'; };
    return smallHero('Rules', 'WEDNESDAY NIGHT SCRAMBLE', '') + '<div class="mv-list rules">' +
      r('Signing up', 'Sign yourself up on My Wednesday. Sign-ups close at noon Wednesday. After that you can drop out or join the wait list, and the first player on the wait list takes an open spot.') +
      r('Teams', 'Teams of two are made after sign-ups close and posted by 4:00 PM, with each team’s starting hole. You won’t get the same partner again for 4 weeks when there are enough players.') +
      r('Tee time', 'Shotgun start at 5:30 PM. Nine holes, two-man scramble.') +
      r('Scores', 'Enter your team’s score after each hole with Enter our scores. Ties are broken on the hardest holes first.') +
      r('Fees (2027)', 'League entry $40, or $20 if you signed up by January 31. Points Game $50 (optional). $10 cash at the course each week you play. Entry is refundable only before March 10, 2027.') +
      r('Green fee', 'No green fee with a valid Margaritaville membership. Non-members pay $35 each Wednesday they play, at the Margaritaville pro shop. The green fee is set and collected by Margaritaville, not the league, can change at any time, and is separate from the $10 weekly buy-in. <a href="https://www.margaritavilleresorts.com/margaritaville-lake-resort-lake-conroe/become-a-member" target="_blank" rel="noopener" onclick="window.msgCount&&msgCount.click&&msgCount.click(\'mvjoin_rules\')" style="color:#e3c46c;font-weight:700">Become a Margaritaville member ›</a>') +
      r('Payouts', '$10 a player each week, all paid back out. 10 or fewer players: the winning team takes it all. 11 to 16: 1st 70%, 2nd 30%. 17 or more: 1st 60%, 2nd 25%, 3rd 15%. Each team’s share is rounded to the nearest $10; anything left over goes to 1st.') +
      r('Points', '10 points for 1st, 6 for 2nd, 4 for 3rd and 1 for playing.') +
      r('Season awards', 'Points Game players only. The Points Game pot ($50 a player) pays the top 3 in season points: 1st 50%, 2nd 25%, 3rd 15%. The last 10% goes to a Random Draw at the end of the season, among Points Game players who played at least half of the Wednesdays held, not counting the top 3.') +
      r('Code of conduct', 'Be respectful and keep your music to yourself. Don’t show up drunk; be fair to your partner. Don’t play if you can’t play your best.') +
      '</div><div class="mv-note light">Questions? Ask David, Karey or Clint, or email info@msg-golf.com.</div>';
  }

  // ---------- Team chat (team-chat.js, Dec 12, 2026) ----------
  // Six tabs: Team sits between This Week and Season.
  var TABS = [['home', 'home', 'My Wednesday'], ['live', 'live', 'Live'], ['week', 'week', 'This Week'], ['team', 'team', 'Team'], ['season', 'season', 'Season'], ['rules', 'rules', 'Rules']];
  var chat = function () { return window.WNSChat && WNSChat.enabled() ? window.WNSChat : null; };
  // Without the Team tab (live, members other than the Commissioners for now): the old five tabs.
  var tabsNow = function () { return chat() ? TABS : TABS.filter(function (t) { return t[0] !== 'team'; }); };
  function teamPage(name) { return chat() ? chat().page(name) : '<div class="mv-empty">Team chat didn’t load. Reopen the app.</div>'; }
  function teamBadge(name) { var n = chat() ? chat().unread(name) : 0; return n ? '<i class="tc-badge">' + (n > 9 ? '9+' : n) + '</i>' : ''; }
  window.mvMe = function () { return me(); };

  // ---------- frame ----------
  function render() {
    var root = document.getElementById('mv');
    if (!root || !document.body.classList.contains('mv-on')) return;
    var name = me();
    var body;
    if (!ready) body = '<div class="mv-empty">Loading…</div>';
    else if (!name && tab !== 'rules' && tab !== 'live' && tab !== 'season' && tab !== 'team') {
      body = smallHero('Welcome', 'WEDNESDAY NIGHT SCRAMBLE', '') + '<div class="mv-empty">We couldn’t match your sign-in to a player on the league list' + (window.WNSAuth && WNSAuth.name ? ' (' + esc(WNSAuth.name) + ')' : '') + '. Ask David, Karey or Clint to check your name in the Players list.</div>';
    } else body = tab === 'team' && !chat() ? pageHome(name) : tab === 'live' ? pageLive(name) : tab === 'week' ? pageWeek(name) : tab === 'season' ? pageSeason(name) : tab === 'rules' ? pageRules() : tab === 'team' ? teamPage(name) : pageHome(name);
    var top = '<div class="mv-top"><span class="brand">MONEY $HOTS GOLF · <span class="long">WEDNESDAY NIGHT SCRAMBLE</span><span class="short">WNS</span> · DEV</span><span class="acts">';
    if (isOwner()) {
      top += '<select class="mv-as" onchange="mvAs(this.value)" aria-label="View as player"><option value="">View as…</option>' +
        allNames().slice().sort().map(function (n) { return '<option' + (n === name ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
        '<button type="button" class="mv-admin" onclick="mvShow(false);showPage(\'commish\')">Commissioner</button>';
    }
    top += '<span class="mv-me" title="' + esc(name || '') + '">' + esc(initials(name || (window.WNSAuth && WNSAuth.name) || '?')) + '</span></span></div>';
    var tabs = tabsNow();
    var nav = '<nav class="mv-nav" aria-label="Main" style="grid-template-columns:repeat(' + tabs.length + ',minmax(0,1fr))">' + tabs.map(function (t) {
      return '<button type="button" class="' + (tab === t[0] ? 'on' : '') + '" onclick="mvTab(\'' + t[0] + '\')">' + svg(t[1]) + '<span>' + t[2] + '</span>' + (t[0] === 'live' && roundState.active ? '<i></i>' : '') + (t[0] === 'team' ? teamBadge(name) : '') + '</button>';
    }).join('') + '</nav>';
    var scroller = root.querySelector('.mv-body');
    var keep = scroller && root.dataset.tab === tab ? scroller.scrollTop : 0;
    var typing = chat() && chat().typing();
    if (chat()) chat().open(tab === 'team');
    root.innerHTML = '<div class="mv-body' + (tab === 'team' ? ' mv-team' : '') + '">' + top + body + (tab === 'team' ? '' : '<div class="mv-foot">© 2026 Money Shots Golf. All rights reserved.</div>') + '</div>' + nav;
    root.dataset.tab = tab;
    root.querySelector('.mv-body').scrollTop = keep;
    if (tab === 'team' && chat()) chat().after(root, typing);
  }

  // ---------- actions ----------
  // During a round (David, Dec 10, 2026): opening the app, or tapping My Wednesday, goes straight to the
  // live leaderboard with his group's scoring below it. "Back to My Wednesday" from there shows the card.
  function inRoundNow() {
    var name = me(), label = name ? myLabel(name) : null;
    if (!roundState.active || !label) return false;
    var t = liveTeams().find(function (x) { return x.label === label; });
    return !t || t.holesPlayed < 9;
  }
  var jumped = false;
  function jumpToRound() {
    if (!ready || !document.body.classList.contains('mv-on') || !inRoundNow()) return;
    if (jumped && tab !== 'home') return; // after the first open, only from My Wednesday
    jumped = true; tab = 'home'; store.set('wns-mv-tab', 'home'); mvScores();
  }
  window.mvTab = function (t) {
    if (t === 'home' && tab === 'home' && inRoundNow()) { mvScores(); return; }
    if (t === 'home' && inRoundNow()) { tab = t; store.set('wns-mv-tab', t); mvScores(); return; }
    tab = t; store.set('wns-mv-tab', t); openTeam = null; render(); var b = document.querySelector('#mv .mv-body'); if (b) b.scrollTop = 0; };
  window.mvOpen = function (label) { openTeam = openTeam === label ? null : label; render(); };
  // View as… lasts for this visit only (David, Dec 10, 2026): every new open starts as you.
  window.mvAs = function (n) { viewAs = n || null; jumped = false; render(); jumpToRound(); };
  window.mvSignup = function (op) {
    var name = me();
    if (!name) return;
    if (op === 'in') { if (!state.playing[name]) togglePlayer(name); }
    else if (op === 'drop') {
      if (isSignupLocked()) lockedSignupTap(name);
      else if (confirm('Take yourself out of this Wednesday?')) togglePlayer(name);
    } else lockedSignupTap(name); // wait list on / off after noon
    setTimeout(render, 50);
  };
  // Enter our scores (David, Dec 10, 2026): the Commissioner's Round screen in the dark green look, live
  // leaderboard on top, and the player's own group already open below it (no group list to pick from).
  window.mvScores = function () {
    var name = me(), label = name ? myLabel(name) : null, slot = label ? startSlot(label, roundState.weekNum || wk()) : null;
    if (slot && typeof getGroupForStart === 'function' && getGroupForStart(slot) && _grp.groupHole !== slot) {
      _grp.groupHole = slot; _grp.curHole = null; _grp.pending = {};
      try { _grpRemember(slot); } catch (e) { /* storage blocked */ }
    }
    mvShow(false, true);
    document.body.classList.add('cmlook');
    roundNav();
    var btn = Array.prototype.find.call(document.querySelectorAll('nav button:not(.cm-hide)'), function (b) { return /Live Scorecard|Round/.test(b.textContent); });
    showPage('scorecard', btn);
    if (typeof renderGroupEntry === 'function') renderGroupEntry();
    window.scrollTo(0, 0);
  };
  // During a round a player's My Wednesday IS the scoring screen (David, Dec 10, 2026): the member tab bar
  // sits under it (not a Back bar), so he can still go to Live, This Week, Season and Rules.
  function roundNav() {
    var nav = document.getElementById('mv-roundnav');
    if (!nav) { nav = document.createElement('nav'); nav.id = 'mv-roundnav'; nav.className = 'mv-nav'; nav.setAttribute('aria-label', 'Main'); document.body.appendChild(nav); }
    var tabs = tabsNow();
    nav.style.gridTemplateColumns = 'repeat(' + tabs.length + ',minmax(0,1fr))';
    nav.innerHTML = tabs.map(function (t) {
      return '<button type="button" class="' + (t[0] === 'home' ? 'on' : '') + '" onclick="' + (t[0] === 'home' ? 'window.scrollTo(0,0)' : 'mvShow(true);mvTab(\'' + t[0] + '\')') + '">' + svg(t[1]) + '<span>' + t[2] + '</span></button>';
    }).join('');
    nav.style.display = ''; document.body.classList.add('mv-round');
    // A Commissioner testing the member view sees exactly what a player sees (his Commissioner screen comes back when he leaves)
    if (document.body.classList.contains('cm')) { document.body.classList.remove('cm'); document.body.dataset.hadCm = '1'; }
    var back = document.getElementById('mv-back'); if (back) back.style.display = 'none';
  }
  // Show or hide the member view. Admins' choice is remembered on that phone.
  window.mvShow = function (on, forScores) {
    if (document.body.dataset.hadCm) { document.body.classList.add('cm'); delete document.body.dataset.hadCm; }
    document.body.classList.toggle('mv-on', !!on);
    if (on || !forScores) document.body.classList.remove('mv-round');
    if (on) { document.body.classList.remove('cmlook'); var rn = document.getElementById('mv-roundnav'); if (rn) rn.style.display = 'none'; }
    document.body.classList.toggle('mv-member', !isOwner());
    if (isOwner()) store.set('wns-mv', on ? '1' : '0');
    var back = document.getElementById('mv-back');
    if (back) back.style.display = (!on && (forScores || !isOwner())) ? '' : 'none';
    if (on) render();
    window.scrollTo(0, 0);
  };
  // the loading screen goes once we know who's signed in and the week's data is in (dev/app.html <head>)
  var started = false;
  function unwait() { if (started && ready) document.documentElement.classList.remove('mv-wait'); }
  window.mvRefresh = function () { ready = true; render(); jumpToRound(); unwait(); };
  window.mvRender = function () { render(); };

  // ---------- setup ----------
  var css = '' +
    '.mv-team{font-size:20px;font-weight:800;line-height:1.25;margin:2px 0 4px}' +
    '.mv-group{font-size:14px;line-height:1.4;color:#5b5a4e;margin-bottom:8px}.mv-group b{color:#1c2b22}' +
    '#mv-roundnav{position:fixed;left:0;right:0;bottom:0;top:auto!important;height:auto!important;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));padding:8px 6px calc(10px + env(safe-area-inset-bottom));background:#0b1611;border-top:1px solid #22372c;z-index:2700;font-family:Inter,-apple-system,system-ui,sans-serif}' +
    '#mv-roundnav button{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:none;color:#a9a593;font-weight:600;font-size:11px;font-family:inherit;min-height:48px;cursor:pointer}body>nav#mv-roundnav button:first-child{display:flex}#mv-roundnav button.on{color:#e3c46c;font-weight:800}' +
    'body.cmlook.mv-round{padding-bottom:calc(84px + env(safe-area-inset-bottom))}body.cmlook.mv-round .msgv-btn,body.cmlook.mv-round .msgfb-fab{bottom:calc(92px + env(safe-area-inset-bottom))!important}body:not(.mv-round) #mv-roundnav{display:none!important}body.mv-round #mv-open{display:none!important}' +
    '.mv-classic{display:block;margin:14px auto 4px;min-height:44px;padding:0 18px;border-radius:12px;border:1px solid #c9a84c;background:transparent;color:#e3c46c;font:600 14px inherit;cursor:pointer}' +
    'body.mv-on{overflow:hidden;background:#0f1d16}' +
    'body.mv-on>*:not(#mv):not(#wns-gate):not(script):not(style){display:none!important}' +
    'body.mv-member>nav button:first-child{display:none}' +
    '#mv{display:none}' +
    'body.mv-on #mv{display:block;position:fixed;inset:0;z-index:1500;background:#0f1d16;color:#f4efe2;font-family:-apple-system,system-ui,"Segoe UI",Roboto,sans-serif}' +
    '#mv *{box-sizing:border-box}' +
    '.mv-body{position:absolute;inset:0 0 calc(70px + env(safe-area-inset-bottom)) 0;overflow-y:auto;-webkit-overflow-scrolling:touch;max-width:640px;margin:0 auto}' +
    '.mv-top{position:absolute;top:0;left:0;right:0;z-index:3;display:flex;justify-content:space-between;align-items:center;padding:calc(12px + env(safe-area-inset-top)) 16px 0;max-width:640px;margin:0 auto}' +
    '.mv-top .brand{font-size:10px;line-height:1.3;font-weight:800;letter-spacing:.16em;color:#e3c46c;text-shadow:0 1px 3px rgba(0,0,0,.6)}' +
    '.mv-top .brand .short{display:none}@media (max-width:520px){.mv-top .brand .long{display:none}.mv-top .brand .short{display:inline}}' +
    '.mv-top .acts{display:flex;gap:6px;align-items:center}' +
    '.mv-me{width:34px;height:34px;border-radius:50%;background:#c9a84c;color:#0f1d16;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center}' +
    '.mv-admin,.mv-as{font-weight:600;font-size:12px;font-family:inherit;border:0;border-radius:8px;padding:7px 9px;background:rgba(15,29,22,.8);color:#f4efe2;max-width:112px}' +
    '.mv-hero{position:relative;height:150px;background:url(img/mv-island-green.jpg) center 60%/cover}' +
    '.mv-hero.big{height:300px;background-position:center 62%}' +
    '.mv-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,20,15,.55) 0%,rgba(10,20,15,.05) 38%,rgba(15,29,22,.95) 100%)}' +
    '.mv-heroText{position:absolute;left:20px;right:20px;bottom:16px}' +
    '.mv-hero.big .mv-heroText{bottom:56px}' +
    '.mv-heroText.row{display:flex;justify-content:space-between;align-items:flex-end}' +
    '.mv-heroText h1{margin:4px 0 0;font-family:Georgia,"Times New Roman",serif;font-size:30px;line-height:1.05;font-weight:800;color:#fff}' +
    '.mv-hero.big h1{font-size:34px}' +
    '.mv-date{font-size:13px;font-weight:600;color:rgba(244,239,226,.9)}' +
    '.mv-kicker{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:800;letter-spacing:.14em;color:#e3c46c}' +
    '.mv-right{font-size:12px;color:#d8d1bb;text-align:right}' +
    '.mv-dot{width:8px;height:8px;border-radius:50%;background:#e0574a;display:inline-block;animation:mvp 1.6s infinite}' +
    '@keyframes mvp{50%{opacity:.35}}' +
    '.mv-card{margin:-40px 16px 0;position:relative;background:#f7f2e6;color:#1b2a21;border-radius:22px;padding:20px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:14px}' +
    '.mv-card.flat{margin-top:14px;box-shadow:none}' +
    '.mv-head{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.12em;color:#7a5c12}' +
    '.mv-head .sub{letter-spacing:0;font-weight:600;color:#4a5848}' +
    '.mv-mini{border:0;background:none;color:#1f5a3f;font-weight:700;font-size:13px;font-family:inherit;letter-spacing:0;padding:4px 0;cursor:pointer}' +
    '.mv-grid3,.mv-grid2{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.mv-grid2{grid-template-columns:repeat(2,minmax(0,1fr))}' +
    '.mv-stat{background:#ece4cf;border-radius:12px;padding:10px 4px;text-align:center}.mv-stat b{display:block;font-size:24px;font-weight:800}.mv-stat span{font-size:11px;color:#4a5848}' +
    '.mv-stat.dark{background:#1b2a21;color:#f4efe2}.mv-stat.dark span{color:#c9c2ad}' +
    '.mv-btn{display:block;width:100%;min-height:56px;border:0;border-radius:14px;background:#c9a84c;color:#0f1d16;font-weight:800;font-size:19px;font-family:inherit;cursor:pointer}' +
    '.mv-in{min-height:56px;border-radius:14px;background:#2d6a4f;color:#fff;font-size:19px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:10px}' +
    '.mv-in.wait{background:#7a5c12}' +
    '.mv-textbtn{border:0;background:none;color:#8a3b2b;font-weight:600;font-size:15px;font-family:inherit;text-decoration:underline;padding:8px;cursor:pointer}' +
    '.mv-note{font-size:13px;color:#4a5848;text-align:center;line-height:1.4}.mv-note.light{color:#b9b29d;margin:10px 16px}' +
    '.mv-big{font-size:22px;font-weight:800}' +
    '.mv-who{display:flex;align-items:center;gap:14px}.mv-who b{display:block;font-size:22px}.mv-who span{font-size:14px;color:#4a5848}.mv-who b.money{color:#1f6b45;font-size:30px}' +
    '.mv-av{width:56px;height:56px;border-radius:50%;background:#1b2a21;color:#e3c46c;font-weight:800;font-size:20px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0}' +
    '.mv-medal{width:64px;height:64px;border-radius:50%;background:#c9a84c;color:#0f1d16;font-family:Georgia,serif;font-size:22px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0}.mv-medal.sm{font-size:13px;font-family:inherit;letter-spacing:.02em}' +
    '.mv-score{display:flex;align-items:baseline;gap:10px}.mv-score b{font-size:46px;line-height:1;font-weight:800}.mv-score b.under{color:#1f6b45}.mv-score b.over{color:#9b3426}.mv-score span{font-size:14px;color:#4a5848}' +
    '.mv-strip{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:4px;text-align:center;font-size:12px}' +
    '.mv-hole{padding:6px 0;border-radius:8px;background:#ece4cf}.mv-hole b{display:block;font-size:15px}.mv-hole.under b{color:#1f6b45}.mv-hole.over b{color:#9b3426}' +
    '.mv-hole.next{background:#f7f2e6;outline:2px solid #c9a84c}.mv-hole.todo{background:#f0ead9;color:#6f7369}' +
    '.mv-strip.in{grid-column:1/-1;margin-top:6px}.mv-hole.sm{background:rgba(255,255,255,.14);padding:4px 0;font-size:11px}' +
    '.mv-links{margin:14px 16px 0;display:flex;flex-direction:column;gap:8px}' +
    '.mv-link{display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border:0;border-radius:16px;background:#1a2c22;color:#f4efe2;text-align:left;font-family:inherit;cursor:pointer}' +
    '.mv-link .t{flex:1}.mv-link b{display:block;font-size:15px}.mv-link .t span{font-size:12px;color:#c4bda7}' +
    '.mv-lbhead,.mv-lbrow{display:grid;grid-template-columns:38px 1fr 54px 44px;gap:8px;align-items:center}' +
    '.mv-lbhead{margin:12px 16px 0;padding:0 12px;font-size:11px;font-weight:700;letter-spacing:.08em;color:#b9b29d}.r{text-align:right}' +
    '.mv-lb{margin:6px 16px 0;display:flex;flex-direction:column;gap:6px}' +
    '.mv-lbrow{width:100%;border:0;border-radius:12px;padding:10px 12px;background:#1a2c22;color:#f4efe2;text-align:left;font-family:inherit;cursor:pointer}' +
    '.mv-lbrow.me{background:#c9a84c;color:#0f1d16}.mv-lbrow .p{font-size:16px;font-weight:800}.mv-lbrow .n{min-width:0}' +
    '.mv-lbrow .n b{display:block;font-size:15px;line-height:1.25}.mv-lbrow .n span{font-size:12px;opacity:.8}.mv-lbrow .s{font-size:18px;font-weight:800}' +
    '.mv-sec{margin:18px 20px 6px;font-size:12px;font-weight:800;letter-spacing:.12em;color:#e3c46c}' +
    '.mv-list{margin:0 16px;display:flex;flex-direction:column;gap:6px}' +
    '.mv-item{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;background:#1a2c22}.mv-item.me{background:#c9a84c;color:#0f1d16}' +
    '.mv-item .n{flex:1;min-width:0}.mv-item .n b{display:block;font-size:15px}.mv-item .n span{font-size:12px;opacity:.8}.mv-item .hc{font-size:13px}' +
    '.mv-item .h{width:40px;text-align:center;font-size:20px;font-weight:800;line-height:1}.mv-item .h span{display:block;font-size:10px;font-weight:600;opacity:.75}' +
    '.mv-rule{padding:14px;border-radius:12px;background:#1a2c22}.mv-rule b{display:block;font-size:15px;color:#e3c46c;margin-bottom:4px}.mv-rule span{font-size:14px;line-height:1.45;color:#e9e3d2}' +
    '.mv-empty{margin:20px 20px;padding:20px;border-radius:16px;background:#1a2c22;text-align:center;font-size:15px;line-height:1.5;color:#e9e3d2}' +
    '.mv-foot{text-align:center;font-size:11px;color:#8d8a7c;padding:24px 0 16px}' +
    '.mv-nav{position:absolute;left:0;right:0;bottom:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));padding:8px 6px calc(10px + env(safe-area-inset-bottom));background:#0b1611;border-top:1px solid #22372c}' +
    '.mv-nav button{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:none;color:#a9a593;font-weight:600;font-size:10.5px;font-family:inherit;min-height:48px;cursor:pointer}' +
    '.mv-nav button.on{color:#e3c46c;font-weight:800}.mv-nav i{position:absolute;top:2px;right:calc(50% - 18px);width:8px;height:8px;border-radius:50%;background:#e0574a}' +
    '#mv-open{background:#c9a84c;color:#1c2b22;border:0;border-radius:8px;padding:6px 10px;font-weight:800;font-size:13px;cursor:pointer}' +
    '#mv-back{position:sticky;top:0;z-index:1900;background:#1c2b22;color:#fff;padding:10px 14px;font:700 15px -apple-system,system-ui,sans-serif;cursor:pointer;border:0;width:100%;text-align:left}';

  function setup() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var root = document.createElement('div'); root.id = 'mv'; document.body.appendChild(root);
    var back = document.createElement('button');
    back.id = 'mv-back'; back.type = 'button'; back.style.display = 'none';
    back.textContent = '‹ Back to My Wednesday';
    back.onclick = function () { mvShow(true); };
    document.body.insertBefore(back, document.body.firstChild.nextSibling);
    var hdr = document.querySelector('header');
    if (hdr) {
      var b = document.createElement('button');
      b.id = 'mv-open'; b.type = 'button'; b.textContent = '📱 Member view'; b.style.display = 'none';
      b.onclick = function () { mvShow(true); if (tab === 'home' && inRoundNow()) mvScores(); };
      hdr.appendChild(b);
    }
  }

  function start() {
    if (window._wnsLoaded) ready = true;
    var owner = isOwner();
    var open = document.getElementById('mv-open');
    if (open) open.style.display = owner ? '' : 'none';
    var want = /[?&]member=1/.test(location.search) || !owner || store.get('wns-mv') === '1';
    mvShow(want);
    jumpToRound();
    started = true; unwait();
  }

  setup();
  if (window.WNSAuth && WNSAuth.ready) WNSAuth.ready.then(start); else document.addEventListener('wns-auth', start);
  setInterval(function () { if (document.body.classList.contains('mv-on') && tab === 'home') render(); }, 30000);
})();
