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

test('celebrity names are capped below the main keyword count', () => {
  const { limitCelebrityMentions } = f;
  const text = '반송동남자눈썹문신 변우석 스타일\n변우석 얘기. 변우석 사진. 변우석처럼. 변우석이 좋아요. 반송동남자눈썹문신 반송동남자눈썹문신';
  const out = limitCelebrityMentions(text, '반송동남자눈썹문신');
  assert.equal(out.split('변우석').length - 1, 2);
  assert.match(out, /그 스타일처럼/);
  assert.match(out, /그분이 좋아요/);
  assert.equal(limitCelebrityMentions('수지눈썹문신 수지 스타일\n수지 수지 수지', '수지눈썹문신'), '수지눈썹문신 수지 스타일\n수지 수지 수지');
});
