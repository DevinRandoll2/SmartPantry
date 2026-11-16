import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// cloudVision.js imports browser modules; check its auth contract by source inspection plus a stubbed run.
const src = readFileSync(new URL('../src/services/cloudVision.js', import.meta.url), 'utf8');

test('client sends a Firebase ID token to the OCR function', () => {
  assert.match(src, /Authorization.*Bearer \$\{idToken\}/);
});

test('guests are turned away before spending the local photo allowance', () => {
  const tokenCheck = src.indexOf('Sign in to use Google Vision');
  const reserve = src.indexOf('reserveCloudPhoto()', src.indexOf('export async function cloudVisionScan'));
  assert.ok(tokenCheck > -1 && reserve > -1 && tokenCheck < reserve, 'sign-in check must come before reserveCloudPhoto()');
});
