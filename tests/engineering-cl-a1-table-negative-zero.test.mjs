import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatTableNumber } from '../converters/engineering-calculations/supports/cl-a1/display-number.mjs';

test('a value that rounds to zero shows as 0, never -0', () => {
  assert.equal(formatTableNumber(-0), '0');
  assert.equal(formatTableNumber(-1e-13), '0');
  assert.equal(formatTableNumber(0), '0');
});

test('other numbers keep seven figures and grouping', () => {
  assert.equal(formatTableNumber(3540), '3,540');
  assert.equal(formatTableNumber(-2.49535), '-2.495');
  assert.equal(formatTableNumber(9600846.2), '9,600,846');
  assert.equal(formatTableNumber(-120000), '-120,000');
});

test('the service loads section says loads go at the pipe axis', () => {
  const html = readFileSync(new URL('../converters/engineering-calculations/supports/cl-a1/index.html', import.meta.url), 'utf8');
  assert.match(html, /Enter the loads at the pipe axis/);
  assert.match(html, /height of the pipe axis above the shoe origin/);
  assert.doesNotMatch(html, /Enter loads at one common reference/);
});
