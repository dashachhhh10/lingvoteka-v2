import assert from 'node:assert/strict';
import test from 'node:test';
import { mixedTasks, translationOptions } from '../src/word-practice-tasks.js';
const words = [
  { id: 'a', translation: 'лимон', partOfSpeech: 'Существительное' },
  { id: 'b', translation: 'кофе', partOfSpeech: 'Существительное' },
  { id: 'c', translation: 'яйцо', partOfSpeech: 'Существительное' },
];
function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}
test('one task per word, all three formats, varied persisted order', () => {
  const firstKinds = new Set<string>();
  for (let seed = 1; seed < 32; seed++) {
    const tasks = mixedTasks(words, rng(seed));
    assert.equal(new Set(tasks.map((t) => t.vocabItemId)).size, 3);
    assert.deepEqual(
      tasks.map((t) => t.position),
      [0, 1, 2],
    );
    assert.deepEqual(new Set(tasks.map((t) => t.kind)), new Set(['card', 'writing', 'choice']));
    firstKinds.add(tasks[0]!.kind);
    for (const item of tasks.filter((t) => t.kind === 'choice')) {
      assert.equal(item.choices!.length, 3);
      assert.equal(item.choices!.filter((o) => o.id === item.vocabItemId).length, 1);
      assert.equal(
        item.choices!.some((o) => 'correct' in o),
        false,
      );
    }
  }
  assert.ok(firstKinds.size >= 2);
});
test('single/identical/overlapping meanings never create an impossible choice', () => {
  assert.deepEqual(translationOptions(words[0]!, [words[0]!]), []);
  const same = [
    { ...words[0]!, id: 'one', translation: 'вставать, подниматься' },
    { ...words[1]!, id: 'two', translation: 'подниматься' },
  ];
  assert.deepEqual(translationOptions(same[0]!, same), []);
  for (let seed = 1; seed <= 12; seed++) {
    assert.notEqual(mixedTasks([words[0]!], rng(seed))[0]!.kind, 'choice');
  }
});
