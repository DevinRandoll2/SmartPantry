// Runs against the LOCAL Firestore emulator only. Start it with: npm run test:rules
import test, {before, after, beforeEach} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment, assertFails, assertSucceeds} from '@firebase/rules-unit-testing';
import {doc, setDoc, getDoc, deleteDoc, addDoc, collection, updateDoc} from 'firebase/firestore';

let env;
const now = new Date().toISOString();
const item = (id, extra = {}) => ({id, product: 'Milk', date: '2026-12-01', dateLabel: 'Expires', category: 'Dairy',
  location: 'Fridge', quantity: 2, barcode: '', used: false, updatedBy: 'Me', createdAt: now, updatedAt: now,
  recognitionSource: '', reminderDays: 0, ...extra});
const event = (extra = {}) => ({action: 'added', itemId: 'i1', product: 'Milk', member: 'Me', at: now, count: 2, remaining: 2, ...extra});

before(async () => {
  env = await initializeTestEnvironment({projectId: 'demo-smartpantry',
    firestore: {rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8')}});
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const as = uid => env.authenticatedContext(uid).firestore();

test('owner can create, read, update and delete an item', async () => {
  const db = as('alice'); const ref = doc(db, 'users/alice/items/i1');
  await assertSucceeds(setDoc(ref, item('i1')));
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(updateDoc(ref, {quantity: 1}));
  await assertSucceeds(deleteDoc(ref));
});
test('signed-out users and other users are denied', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'users/alice/items/i1'), item('i1')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/alice/items/i1')));
  await assertFails(getDoc(doc(as('bob'), 'users/alice/items/i1')));
  await assertFails(setDoc(doc(as('bob'), 'users/alice/items/i2'), item('i2')));
});
test('invalid items are rejected', async () => {
  const db = as('alice');
  await assertFails(setDoc(doc(db, 'users/alice/items/i1'), item('i1', {product: ''})));
  await assertFails(setDoc(doc(db, 'users/alice/items/i1'), item('i1', {quantity: 0})));
  await assertFails(setDoc(doc(db, 'users/alice/items/i1'), item('i1', {extraField: 'x'})));
  await assertFails(setDoc(doc(db, 'users/alice/items/i1'), item('other')));
});
test('activity log: owner can append and read, nobody can edit or delete', async () => {
  const db = as('alice');
  const ref = await assertSucceeds(addDoc(collection(db, 'users/alice/activity'), event()));
  await assertSucceeds(getDoc(ref));
  await assertFails(updateDoc(ref, {count: 5}));
  await assertFails(deleteDoc(ref));
  await assertFails(addDoc(collection(db, 'users/alice/activity'), event({action: 'hacked'})));
  await assertFails(addDoc(collection(db, 'users/bob/activity'), event()));
});
test('any other path is denied', async () => {
  await assertFails(setDoc(doc(as('alice'), 'secrets/x'), {a: 1}));
});
