import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const f = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../src/lib/prompts/filters.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: f, require: () => ({}) });
const clean = (t) => f.filterForeignWords(f.filterBannedWords(t));

test('superlative filter keeps sentences grammatical', () => {
  assert.equal(clean('가장 먼저 여쭤보는 게'), '먼저 여쭤보는 게');
  assert.equal(clean('이게 가장 중요한 부분'), '이게 중요한 부분');
  assert.equal(clean('엄청난 차이'), '큰 차이');
  assert.equal(clean('가장자리'), '가장자리');
});

test('effectiveness wording is replaced per conjugation', () => {
  assert.equal(clean('사진이 들어가면 효과적이에요'), '사진이 들어가면 도움이 돼요');
  assert.equal(clean('특히 효과적으로 맞는'), '특히 잘 맞는');
});

test('platform names become Korean instead of disappearing', () => {
  assert.equal(clean('가끔 Instagram에서 본 컬러'), '가끔 인스타에서 본 컬러');
  assert.equal(clean('SNS에서 보고'), 'SNS에서 보고');
});
