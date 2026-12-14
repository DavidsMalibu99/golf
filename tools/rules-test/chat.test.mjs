// Rules tests for the Wednesday Scramble team chat (tools/wns-firestore.rules), Dec 14, 2026.
// Run: npx firebase emulators:exec --only firestore --project demo-wns "node --test chat.test.mjs"
// © 2026 Money Shots Golf. All rights reserved.
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, deleteDoc, getDoc, deleteField, serverTimestamp } from 'firebase/firestore';

let env;
const MEM = '+19365550001', MEM2 = '+19365550002', OWN = '+19365550009';
const db = (uid, phone) => env.authenticatedContext(uid, { phone_number: phone }).firestore();
const msg = (d, id) => doc(d, 'wns2/chat/messages/' + id);

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-wns', firestore: { rules: readFileSync('../wns-firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore();
    await setDoc(doc(f, 'wnsMembers/' + MEM), { name: 'Mem One', kind: 'phone', owner: false });
    await setDoc(doc(f, 'wnsMembers/' + MEM2), { name: 'Mem Two', kind: 'phone', owner: false });
    await setDoc(doc(f, 'wnsMembers/' + OWN), { name: 'Owner', kind: 'phone', owner: true });
    await setDoc(msg(f, 'm2'), { text: 'from two', name: 'Mem Two', uid: 'u2', at: new Date(), kind: 'msg' });
    await setDoc(msg(f, 'm1'), { text: 'from one', name: 'Mem One', uid: 'u1', at: new Date(), kind: 'msg' });
  });
});
after(async () => { await env.cleanup(); });

const m = (o) => Object.assign({ text: 'hi', name: 'Mem One', uid: 'u1', at: serverTimestamp(), kind: 'msg' }, o);

test('member posts a message as himself', () => assertSucceeds(setDoc(msg(db('u1', MEM), 'a'), m())));
test('member cannot post as someone else', () => assertFails(setDoc(msg(db('u1', MEM), 'b'), m({ uid: 'u2' }))));
test('member cannot post an announcement', () => assertFails(setDoc(msg(db('u1', MEM), 'c'), m({ kind: 'announce', to: 'all' }))));
test('owner posts an announcement', () => assertSucceeds(setDoc(msg(db('o', OWN), 'd'), m({ uid: 'o', kind: 'announce', to: 'week', week: 3 }))));
test('no extra fields', () => assertFails(setDoc(msg(db('u1', MEM), 'e'), m({ deleted: false }))));
test('no empty or huge text', async () => {
  await assertFails(setDoc(msg(db('u1', MEM), 'f'), m({ text: '' })));
  await assertFails(setDoc(msg(db('u1', MEM), 'g'), m({ text: 'x'.repeat(1001) })));
});
test('outsider cannot read or post', async () => {
  await assertFails(getDoc(msg(db('x', '+19365559999'), 'm1')));
  await assertFails(setDoc(msg(db('x', '+19365559999'), 'h'), m({ uid: 'x' })));
});
test('member reads', () => assertSucceeds(getDoc(msg(db('u1', MEM), 'm2'))));
test('like and unlike only your own', async () => {
  await assertSucceeds(updateDoc(msg(db('u1', MEM), 'm2'), { 'likes.u1': true }));
  await assertSucceeds(updateDoc(msg(db('u1', MEM), 'm2'), { 'likes.u1': deleteField() }));
  await assertFails(updateDoc(msg(db('u1', MEM), 'm2'), { 'likes.u3': true }));
});
test('cannot edit someone else\'s text', () => assertFails(updateDoc(msg(db('u1', MEM), 'm2'), { text: 'changed' })));
test('cannot turn a message into an announcement', () => assertFails(updateDoc(msg(db('u1', MEM), 'm1'), { kind: 'announce' })));
test('member cannot delete someone else\'s', () => assertFails(updateDoc(msg(db('u1', MEM), 'm2'), { deleted: true, deletedBy: 'u1', text: '' })));
test('member soft-deletes his own', () => assertSucceeds(updateDoc(msg(db('u1', MEM), 'm1'), { deleted: true, deletedBy: 'u1', text: '' })));
test('owner soft-deletes anyone\'s', () => assertSucceeds(updateDoc(msg(db('o', OWN), 'm2'), { deleted: true, deletedBy: 'o', text: '' })));
test('only owners delete for good', async () => {
  await assertFails(deleteDoc(msg(db('u1', MEM), 'a')));
  await assertSucceeds(deleteDoc(msg(db('o', OWN), 'a')));
});
test('last seen (Dec 14): a member notes his own login under wns2/seen/logins; outsiders cannot', async () => {
  await assertSucceeds(setDoc(doc(db('u1', MEM), 'wns2/seen/logins/u1'), { playerId: 'p1', name: 'Mem One', owner: false, at: serverTimestamp(), days: 1 }, { merge: true }));
  await assertSucceeds(getDoc(doc(db('o', OWN), 'wns2/seen/logins/u1')));
  await assertFails(setDoc(doc(db('x', '+19365559999'), 'wns2/seen/logins/x'), { name: 'x' }));
});
test('rest of the league still works (round scores, check-ins)', async () => {
  await assertSucceeds(setDoc(doc(db('u1', MEM), 'wns2/round2027/teamScores/t1'), { scores: '[4]' }));
  await assertSucceeds(setDoc(doc(db('u1', MEM), 'wns2/state2027'), { weekNum: 1 }));
  await assertSucceeds(setDoc(doc(db('u1', MEM), 'wns2/round2027/cards/w1-h1'), { img: 'x' }));
  await assertSucceeds(deleteDoc(doc(db('u1', MEM), 'wns2/round2027/cards/w1-h1')));
  await assertFails(setDoc(doc(db('u1', MEM), 'wns2/players'), { roster: [] }));
  await assertFails(setDoc(doc(db('u1', MEM), 'wns2/ghinbot'), { x: 1 }));
  await assertFails(deleteDoc(doc(db('u1', MEM), 'wns2/state2027')));
  await assertSucceeds(deleteDoc(doc(db('o', OWN), 'wns2/state2027')));
  await assertSucceeds(setDoc(doc(db('o', OWN), 'wns2/players'), { roster: [] }));
});
