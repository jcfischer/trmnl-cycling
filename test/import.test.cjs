const test = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')

test('TRMNL import description is under 35 characters', () => {
  const length = Number(execFileSync('ruby', [
    '-ryaml', '-e', 'puts YAML.safe_load(File.read(ARGV.first)).fetch("description").length',
    require.resolve('../src/settings.yml')
  ]))
  assert.ok(length < 35, `Description too long (${length} characters)`)
})

test('shared template including offline zone lookup fits the TRMNL import limit', () => {
  const bytes = require('node:fs').statSync(require.resolve('../src/shared.liquid')).size
  assert.ok(bytes < 100000, String(bytes))
})
