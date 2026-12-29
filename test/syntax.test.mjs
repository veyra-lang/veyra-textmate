import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import onig from 'vscode-oniguruma'
import textmate from 'vscode-textmate'

const require = createRequire(import.meta.url)
const wasm = await readFile(require.resolve('vscode-oniguruma/release/onig.wasm'))
await onig.loadWASM(wasm)
const path = new URL('../syntaxes/veyra.tmLanguage.json', import.meta.url)
const raw = textmate.parseRawGrammar(await readFile(path, 'utf8'), path.pathname)
const registry = new textmate.Registry({
  onigLib: Promise.resolve({
    createOnigScanner: patterns => new onig.OnigScanner(patterns),
    createOnigString: source => new onig.OnigString(source)
  }),
  loadGrammar: async scope => scope === 'source.veyra' ? raw : null
})
const grammar = await registry.loadGrammar('source.veyra')

function tokens(source) {
  let stack = textmate.INITIAL
  const result = []
  for (const line of source.split('\n')) {
    const row = grammar.tokenizeLine(line, stack)
    stack = row.ruleStack
    for (const { startIndex, endIndex, scopes } of row.tokens) {
      const value = line.slice(startIndex, endIndex)
      if (value.trim()) result.push({ value, scopes })
    }
  }
  return result
}

function expectToken(list, value, scope) {
  assert.ok(list.some(t => t.value === value && t.scopes.includes(scope + '.veyra')),
    JSON.stringify({ value, scope, list }))
}

test('declares the language and primary extension', () => {
  assert.equal(raw.scopeName, 'source.veyra')
  assert.deepEqual(raw.fileTypes, ['vey'])
  assert.equal(grammar.tokenizeLine('').stoppedEarly, false)
})

test('recognizes declarations and calls with Unicode identifiers', () => {
  const list = tokens('pub fn Δt(café: real) -> real = sqrt(café)\nlet δ = Δt(9.0)')
  expectToken(list, 'pub', 'storage.modifier')
  expectToken(list, 'fn', 'storage.type.function')
  expectToken(list, 'Δt', 'entity.name.function')
  expectToken(list, 'Δt', 'variable.function')
  expectToken(list, 'café', 'variable.other')
  expectToken(list, 'sqrt', 'support.function.builtin')
  expectToken(list, '->', 'keyword.operator.arrow')
  expectToken(list, 'real', 'storage.type.primitive')
})

test('scopes modules, structs and renamed imports', () => {
  const list = tokens('module Routing { pub struct Hop { cost: int } }\nimport Routing { Hop as Edge }')
  expectToken(list, 'Routing', 'entity.name.namespace')
  expectToken(list, 'Hop', 'entity.name.type')
  expectToken(list, 'as', 'storage.modifier')
})

test('distinguishes stored fields and compound operators from a range', () => {
  const list = tokens('field lanes[8] { queued: int }\nfor i in 0..lanes.len { lanes[i].queued >>>= 1 }')
  expectToken(list, 'field', 'storage.type')
  expectToken(list, 'for', 'keyword.control')
  expectToken(list, '..', 'keyword.operator.range')
  expectToken(list, 'len', 'variable.other.member')
  expectToken(list, 'queued', 'variable.other.member')
  expectToken(list, '>>>=', 'keyword.operator')
  assert.equal(list.find(t => t.value === 'lanes' && t.scopes.includes('variable.other.member.veyra')), undefined)
})

test('keeps decimal points separate from inclusive and exclusive ranges', () => {
  const list = tokens('0..12 1..=8 .25 4.5e-2f64 1_000ms 2s 90deg')
  expectToken(list, '..', 'keyword.operator.range')
  expectToken(list, '..=', 'keyword.operator.range')
  for (const number of ['0', '12', '1', '8', '.25', '4.5e-2', '1_000', '2', '90']) {
    expectToken(list, number, 'constant.numeric.decimal')
  }
  for (const suffix of ['f64', 'ms', 's', 'deg']) {
    expectToken(list, suffix, 'storage.type.numeric-suffix')
  }
})

test('distinguishes packed integers, decimal big integers and a pipeline', () => {
  const list = tokens('const BITS = 0xff_00 | 0b1010_0101\nbig total[40] = 123_456n\nBITS |> popcnt()')
  expectToken(list, 'BITS', 'variable.other.constant')
  expectToken(list, '0xff_00', 'constant.numeric.hex')
  expectToken(list, '0b1010_0101', 'constant.numeric.binary')
  expectToken(list, '123_456n', 'constant.numeric.big')
  expectToken(list, '|>', 'keyword.operator.pipeline')
})

test('nests block comments and resumes after the last terminator', () => {
  const list = tokens('/* outer\n  /* nested */ still a comment\n*/ var counter = 0 // lower\n# upper')
  const outside = list.filter(t => !t.scopes.includes('comment.block.veyra'))
  assert.deepEqual(outside.map(t => t.value), ['var', 'counter', '=', '0', '// lower', '# upper'])
  expectToken(list, '# upper', 'comment.line.number-sign')
  expectToken(list, '// lower', 'comment.line.double-slash')
})

test('keeps comment markers inside a string and recognizes escapes', () => {
  const list = tokens('test "/* // # \\" \\u0041 \\n" { assert true }')
  expectToken(list, 'test', 'keyword.other')
  for (const escape of ['\\"', '\\u0041', '\\n']) {
    expectToken(list, escape, 'constant.character.escape')
  }
  assert.ok(!list.some(t => t.scopes.some(s => s.startsWith('comment.'))))
  expectToken(list, 'true', 'constant.language.boolean')
})

test('recovers after an unfinished single-line string', () => {
  const list = tokens('test "bad \\q\nfn next() -> bool = false')
  expectToken(list, '\\q', 'invalid.illegal.escape')
  expectToken(list, 'next', 'entity.name.function')
  expectToken(list, 'false', 'constant.language.boolean')
})

test('leaves keyword prefixes and combining marks intact', () => {
  const list = tokens('trueValue repeatable café2 ab\u0301c returnπ x1f32')
  for (const name of ['trueValue', 'repeatable', 'café2', 'ab\u0301c', 'returnπ', 'x1f32']) {
    expectToken(list, name, 'variable.other')
  }
})
