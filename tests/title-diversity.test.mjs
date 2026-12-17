import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const d = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../src/lib/title-diversity.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: d });

// 실제 장기 회원(광주) 제목 패턴을 줄인 예
const past = [
  ['광주 남자 눈썹 , 남자 눈썹은 무조건 자연스러워야 합니다.', '광주 남자 눈썹'],
  ['광주자연눈썹 잘하는 곳 , 자연눈썹했는데 진하게 느껴지셨나요?', '광주자연눈썹 잘하는 곳'],
  ['첨단 눈썹문신 , 진한 눈썹이 싫다면 이 글을 읽어보셔야 합니다!', '첨단 눈썹문신'],
  ['목포 눈썹문신 , 무조건 자연스러운 눈썹을 원하신다면 이 글을 읽어보세요', '목포 눈썹문신'],
  ['광주 눈썹 잘하는곳 , 자연스러움이 중요하다면 이것이 중요합니다!', '광주 눈썹 잘하는곳'],
  ['담양 눈썹문신 , 자연스러운 눈썹은 이것에서 만들어집니다', '담양 눈썹문신'],
  ['수완지구 눈썹문신 , 자연스러운 눈썹은 이것이 중요합니다', '수완지구 눈썹문신'],
  ['광주 눈썹정리 , 짙은 눈썹이면 반영구 꼭 필요할까요?', '광주 눈썹정리'],
  ['광주 콤보눈썹 , 콤보눈썹이면 진하지 않을까요?', '광주 콤보눈썹'],
  ['광주 눈썹 컨설팅 , 아직도 컨설팅이 필요 없다고 느끼실까요?', '광주 눈썹 컨설팅'],
].map(([t, k]) => d.stripKeyword(t, k));

test('overused hooks are found from the owner own past titles', () => {
  const labels = d.findOverusedHooks(past, '광주 눈썹문신').map(h => h.label);
  assert.ok(labels.includes('자연스러운'));
  assert.ok(labels.includes("'이것' / 이 한 가지"));
  assert.ok(labels.some(l => l.includes('쉼표')));
  assert.match(d.overusedHooksPrompt(past, '광주 눈썹문신'), /최근 제목 10개 중/);
});

test('keyword words are not counted as hooks', () => {
  assert.equal(d.stripKeyword('대명동극사실적인 여자눈썹문신 고르는 기준', '대명동극사실적인 여자눈썹문신'), '고르는 기준');
});

test('candidates repeating overused hooks move out when enough fresh ones exist', () => {
  const candidates = [
    { title: '광주 눈썹문신 , 자연스러운 눈썹은 이것이 중요합니다', style: 'a' },
    { title: '광주 눈썹문신 상담에서 얼굴 비율을 재는 순서', style: 'b' },
    { title: '광주 눈썹문신 색이 빠지는 속도는 피부 타입마다 달라요', style: 'c' },
    { title: '광주 눈썹문신 겨울에 받으면 회복이 편한 이유', style: 'd' },
    { title: '광주 눈썹문신 리터치 때 디자인을 바꿔도 될까요?', style: 'e' },
    { title: '광주 눈썹문신 처음 받는 날 준비할 것', style: 'f' },
  ];
  const picked = d.pickDiverseTitles(candidates, past, '광주 눈썹문신', 4).map(c => c.style);
  assert.ok(!picked.includes('a'));
  assert.ok(picked.length >= 4);
});

test('never returns fewer than the minimum when everything overlaps', () => {
  const same = Array.from({ length: 5 }, (_, i) => ({ title: `광주 눈썹문신 , 자연스러운 눈썹은 이것이 중요합니다 ${i}`, style: String(i) }));
  assert.equal(d.pickDiverseTitles(same, past, '광주 눈썹문신', 4).length, 4);
});

test('new members with few titles get no restriction', () => {
  assert.equal(d.findOverusedHooks(past.slice(0, 5), '광주 눈썹문신').length, 0);
});

test('title types rotate between requests and keep seven kinds', () => {
  const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const a = d.buildTitleTypesPrompt({ keyword: '광주 눈썹문신', isReviewStyle: false, month: 12, rng: seeded(1) });
  const b = d.buildTitleTypesPrompt({ keyword: '광주 눈썹문신', isReviewStyle: false, month: 12, rng: seeded(7) });
  assert.equal(a.styles.length, 7);
  assert.equal(new Set(a.styles).size, 7);
  assert.notDeepEqual(Array.from(a.styles).sort(), Array.from(b.styles).sort());
  assert.ok(!/아직도 \$|잘한다는 곳, 절대/.test(a.text));
  JSON.parse(a.json);
});

test('review style always keeps a visit review title and no practitioner-only types', () => {
  const r = d.buildTitleTypesPrompt({ keyword: '잠실 속눈썹펌', isReviewStyle: true, month: 12, rng: () => 0.3 });
  assert.ok(r.styles.includes('방문 후기형'));
  assert.ok(!r.styles.includes('기준 공개형'));
});
