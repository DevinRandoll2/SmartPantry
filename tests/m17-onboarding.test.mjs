import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const guide=readFileSync(new URL('../src/components/OnboardingGuide.jsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
test('six tutorial steps cover scanning, verification, Firestore, household sync, and reminders',()=>{
  for(const phrase of ['Photograph the front','Capture the printed date','Verify the smart scan','Save to Firebase Firestore','Keep the household in sync','Turn on expiration reminders'])
    assert.ok(guide.includes(phrase),phrase);
});
test('tutorial can be reopened and dismissed without deleting inventory',()=>{
  assert.match(app,/setShowTutorial\(true\)/);
  assert.match(app,/smartpantry_tutorial_seen/);
  assert.match(app,/saveLocalInventory\(localInventory\)/);
});
test('cloud account and local import option are present in the app',()=>{
  assert.match(app,/<CloudAccount/);
  assert.match(app,/importGuestItems/);
  assert.match(app,/newItemsToImport/);
});
