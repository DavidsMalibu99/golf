/* A stand-in for Firebase Firestore (compat API) that serves a saved copy of the data, with no
   database and no sign-in. Used by pages kept as archives or demos (Dec 10, 2026). Load it in place
   of the two gstatic firebase scripts, after setting window.FAKESTORE_SEED = { "<collection>": {
   "<docId>": { data: {...}, sub: { "<collection>": { "<docId>": { data } } } } } }.
   Writes go to memory only (and to this browser when FAKESTORE_KEEP names a storage key), so a demo
   can be played with and the saved copy never changes.
   © 2026 Money Shots Golf. All rights reserved. */
(function () {
  var seed = window.FAKESTORE_SEED || {};
  var KEEP = window.FAKESTORE_KEEP || null;
  var store = JSON.parse(JSON.stringify(seed));
  if (KEEP) { try { var saved = localStorage.getItem(KEEP); if (saved) store = JSON.parse(saved); } catch (e) {} }
  var listeners = [];
  var save = function () { if (KEEP) { try { localStorage.setItem(KEEP, JSON.stringify(store)); } catch (e) {} } };
  var tick = function () { save(); setTimeout(function () { listeners.slice().forEach(function (l) { l(); }); }, 0); };
  var copy = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  var SERVER_TS = { __ts: true };
  var fix = function (v) {
    if (v && v.__ts) return new Date().toISOString();
    if (v && v.__del) return undefined;
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) { var x = fix(v[k]); if (x !== undefined) o[k] = x; } return o; }
    return v;
  };
  var merge = function (a, b) {
    var o = a && typeof a === 'object' && !Array.isArray(a) ? copy(a) : {};
    for (var k in b) {
      if (b[k] && b[k].__del) { delete o[k]; continue; }
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && !b[k].__ts) o[k] = merge(o[k], b[k]);
      else o[k] = fix(b[k]);
    }
    return o;
  };
  var coll = function (path) { // path: ['wns2'] or ['wns2','round','teamScores']
    var node = store;
    for (var i = 0; i < path.length; i++) {
      if (i % 2 === 0) { node[path[i]] = node[path[i]] || {}; node = node[path[i]]; }
      else { node[path[i]] = node[path[i]] || {}; node[path[i]].sub = node[path[i]].sub || {}; node = node[path[i]].sub; }
    }
    return node;
  };
  // Timestamps were saved as ISO text; give them toDate()/toMillis() like Firestore's.
  var stamp = function (v) {
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) {
      var d = new Date(v); return { toDate: function () { return d; }, toMillis: function () { return +d; }, seconds: Math.floor(d / 1000), toString: function () { return v; } };
    }
    if (Array.isArray(v)) return v.map(stamp);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) o[k] = stamp(v[k]); return o; }
    return v;
  };
  function DocSnap(ref, d) { this.id = ref.id; this.ref = ref; this.exists = !!(d && d.data); this._d = d; }
  DocSnap.prototype.data = function () { return this.exists ? stamp(copy(this._d.data)) : undefined; };
  DocSnap.prototype.get = function (f) { var x = this.data(); return x ? x[f] : undefined; };
  function QuerySnap(docs) { this.docs = docs; this.size = docs.length; this.empty = !docs.length; }
  QuerySnap.prototype.forEach = function (fn) { this.docs.forEach(fn); };
  QuerySnap.prototype.docChanges = function () { return this.docs.map(function (d) { return { type: 'added', doc: d }; }); };

  function DocumentReference(path) { this._p = path; this.id = path[path.length - 1]; this.path = path.join('/'); }
  DocumentReference.prototype._node = function () { return coll(this._p.slice(0, -1))[this.id]; };
  DocumentReference.prototype.collection = function (n) { return new CollectionReference(this._p.concat([n])); };
  DocumentReference.prototype.get = function () { return Promise.resolve(new DocSnap(this, this._node())); };
  DocumentReference.prototype.onSnapshot = function (fn) {
    var self = this, l = function () { fn(new DocSnap(self, self._node())); };
    listeners.push(l); setTimeout(l, 0);
    return function () { listeners = listeners.filter(function (x) { return x !== l; }); };
  };
  DocumentReference.prototype.set = function (data, opt) {
    var c = coll(this._p.slice(0, -1)), cur = c[this.id] || {};
    c[this.id] = { data: opt && opt.merge ? merge(cur.data, data) : fix(data), sub: cur.sub };
    tick(); return Promise.resolve();
  };
  DocumentReference.prototype.update = function (data) {
    var c = coll(this._p.slice(0, -1)), cur = c[this.id] || {}, o = copy(cur.data) || {};
    for (var k in data) {
      var parts = k.split('.'), t = o;
      for (var i = 0; i < parts.length - 1; i++) { t[parts[i]] = t[parts[i]] || {}; t = t[parts[i]]; }
      if (data[k] && data[k].__del) delete t[parts[parts.length - 1]]; else t[parts[parts.length - 1]] = fix(data[k]);
    }
    c[this.id] = { data: o, sub: cur.sub }; tick(); return Promise.resolve();
  };
  DocumentReference.prototype.delete = function () { var c = coll(this._p.slice(0, -1)); if (c[this.id]) delete c[this.id].data; tick(); return Promise.resolve(); };

  function Query(path, filters, order, lim) { this._p = path; this._f = filters || []; this._o = order || []; this._l = lim || 0; }
  Query.prototype.where = function (f, op, v) { return new this.constructor(this._p, this._f.concat([[f, op, v]]), this._o, this._l); };
  Query.prototype.orderBy = function (f, dir) { return new this.constructor(this._p, this._f, this._o.concat([[f, dir || 'asc']]), this._l); };
  Query.prototype.limit = function (n) { return new this.constructor(this._p, this._f, this._o, n); };
  Query.prototype._docs = function () {
    var c = coll(this._p), self = this, out = [];
    Object.keys(c).forEach(function (id) {
      if (!c[id] || !c[id].data) return;
      var d = c[id].data, ok = self._f.every(function (f) {
        var v = d[f[0]];
        switch (f[1]) { case '==': return v === f[2]; case '!=': return v !== f[2]; case '<': return v < f[2]; case '<=': return v <= f[2];
          case '>': return v > f[2]; case '>=': return v >= f[2]; case 'in': return f[2].indexOf(v) >= 0;
          case 'array-contains': return Array.isArray(v) && v.indexOf(f[2]) >= 0; default: return true; }
      });
      if (ok) out.push(new DocSnap(new DocumentReference(self._p.concat([id])), c[id]));
    });
    this._o.forEach(function (o) {
      out.sort(function (a, b) { var x = a._d.data[o[0]], y = b._d.data[o[0]]; var r = x < y ? -1 : x > y ? 1 : 0; return o[1] === 'desc' ? -r : r; });
    });
    return this._l ? out.slice(0, this._l) : out;
  };
  Query.prototype.get = function () { return Promise.resolve(new QuerySnap(this._docs())); };
  Query.prototype.onSnapshot = function (fn) {
    var self = this, l = function () { fn(new QuerySnap(self._docs())); };
    listeners.push(l); setTimeout(l, 0);
    return function () { listeners = listeners.filter(function (x) { return x !== l; }); };
  };
  function CollectionReference(path) { Query.call(this, path); this.id = path[path.length - 1]; }
  CollectionReference.prototype = Object.create(Query.prototype);
  CollectionReference.prototype.constructor = Query;
  CollectionReference.prototype.doc = function (id) { return new DocumentReference(this._p.concat([id || ('id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8))])); };
  CollectionReference.prototype.add = function (data) { var r = this.doc(); return r.set(data).then(function () { return r; }); };

  function WriteBatch() { this._ops = []; }
  WriteBatch.prototype.set = function (r, d, o) { this._ops.push(function () { return r.set(d, o); }); return this; };
  WriteBatch.prototype.update = function (r, d) { this._ops.push(function () { return r.update(d); }); return this; };
  WriteBatch.prototype.delete = function (r) { this._ops.push(function () { return r.delete(); }); return this; };
  WriteBatch.prototype.commit = function () { this._ops.forEach(function (f) { f(); }); return Promise.resolve(); };

  var db = {
    collection: function (n) { return new CollectionReference([n]); },
    doc: function (p) { return new DocumentReference(p.split('/')); },
    batch: function () { return new WriteBatch(); },
    runTransaction: function (fn) {
      var t = { get: function (r) { return r.get(); }, set: function (r, d, o) { r.set(d, o); return t; }, update: function (r, d) { r.update(d); return t; }, delete: function (r) { r.delete(); return t; } };
      return Promise.resolve(fn(t));
    },
    enablePersistence: function () { return Promise.resolve(); },
    settings: function () {},
  };
  var firestore = function () { return db; };
  firestore.FieldValue = {
    serverTimestamp: function () { return SERVER_TS; },
    delete: function () { return { __del: true }; },
    increment: function (n) { return n; },
    arrayUnion: function () { return Array.prototype.slice.call(arguments); },
  };
  firestore.Timestamp = { now: function () { return stamp(new Date().toISOString()); }, fromDate: function (d) { return stamp(d.toISOString()); } };
  firestore.DocumentReference = DocumentReference;
  firestore.CollectionReference = CollectionReference;
  firestore.Query = Query;
  firestore.WriteBatch = WriteBatch;
  window.firebase = {
    initializeApp: function () { return { firestore: firestore }; },
    apps: [{}],
    firestore: firestore,
    auth: function () { return { onAuthStateChanged: function (f) { setTimeout(function () { f(null); }, 0); return function () {}; } }; },
    __fake: true,
  };
  window.FAKESTORE_RESET = function () { if (KEEP) { try { localStorage.removeItem(KEEP); } catch (e) {} } location.reload(); };
})();
