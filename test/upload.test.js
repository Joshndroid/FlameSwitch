const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { hasValidSignature } = require('../middleware/multer');

const check = (content) => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'up-')), 'f');
  fs.writeFileSync(file, content);
  return hasValidSignature(file);
};

test('accepts SVG uploads', () => {
  assert.ok(check('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
  assert.ok(check('<?xml version="1.0"?>\n<!-- x -->\n<!DOCTYPE svg>\n<svg>'));
  assert.ok(check(Buffer.from('89504e470d0a1a0a', 'hex')));
  assert.ok(!check('<html><svg></svg></html>'));
  assert.ok(!check('hello'));
  assert.ok(check('<!DOCTYPE svg>\n<!-- c -->\n<svg>'));
  assert.ok(!check('<!--' + '-'.repeat(1000)));
});
