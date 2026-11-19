const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.dirname(__dirname)
JSON.parse(fs.readFileSync(path.join(root, 'tokens.json'), 'utf8'))
const html = fs.readFileSync(path.join(root, 'START-HERE.html'), 'utf8')
for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  const value = match[1]
  if (!value.startsWith('#') && !/^https?:/.test(value)) assert.ok(fs.existsSync(path.join(root, value)), 'Missing local asset: ' + value)
}
for (const file of ['gaming-setup.jpg', 'gaming-flatlay.jpg']) {
  const bytes = fs.readFileSync(path.join(root, 'assets', 'photos', file))
  assert.equal(bytes[0], 255)
  assert.equal(bytes[1], 216)
}
const sources = fs.readFileSync(path.join(root, 'SOURCES.csv'), 'utf8').trim().split(/\r?\n/)
assert.equal(sources.length - 1, 17)
console.log('Passed: local gallery links, design-token JSON, two JPEG signatures, 17 source records.')
