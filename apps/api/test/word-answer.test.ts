import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptedWordForms,
  checkWordAnswer,
  normalizeWordAnswer,
  spellingDifference,
} from '../src/word-answer.js';

test('normalizes case, apostrophes, Unicode and punctuation without discarding meaningful accents', () => {
  assert.equal(normalizeWordAnswer('  L’ UOVO!  '), "l'uovo");
  assert.equal(normalizeWordAnswer('IL  CAFFE\u0300.'), 'il caffè');
  assert.equal(checkWordAnswer('il limone', 'IL LIMONE').correct, true);
  assert.equal(checkWordAnswer('il caffè', 'il caffe').correct, false);
  assert.match(checkWordAnswer('il caffè', 'il caffe').message, /ударение/);
  assert.equal(checkWordAnswer('è', 'e').correct, false);
  assert.equal(checkWordAnswer('/', 'limone').correct, false);
  assert.equal(checkWordAnswer('/', 'limone').expected, '/');
});
test('accepts full singular/plural and explicit gender endings, including within phrases', () => {
  assert.deepEqual(acceptedWordForms('l’uovo / le uova'), ["l'uovo", 'le uova']);
  assert.equal(checkWordAnswer('l’uovo / le uova', 'le uova').correct, true);
  assert.deepEqual(acceptedWordForms('stanco/a'), ['stanco', 'stanca']);
  assert.deepEqual(
    acceptedWordForms('sono stanco/a e contento/a').sort(),
    [
      'sono stanco e contento',
      'sono stanco e contenta',
      'sono stanca e contento',
      'sono stanca e contenta',
    ].sort(),
  );
  assert.equal(checkWordAnswer('la faccia / le facce', 'le face').expected, 'le facce');
});
test('requires saved articles, keeps skip incorrect, and accepts confirmed synonyms only', () => {
  assert.equal(checkWordAnswer('il limone', 'limone').correct, false);
  assert.match(checkWordAnswer('il limone', 'limone').message, /артикль/);
  assert.equal(checkWordAnswer('il limone', 'il limone', true).correct, false);
  assert.equal(checkWordAnswer('la faccia', 'il viso').correct, false);
  assert.equal(checkWordAnswer('la faccia', 'il viso', false, ['il viso']).correct, true);
});
test('highlights actual insertions/deletions and preserves both input and expected text', () => {
  assert.deepEqual(spellingDifference('limone', 'il limone'), [
    { kind: 'missing', typed: '', expected: 'il ' },
    { kind: 'same', typed: 'limone', expected: 'limone' },
  ]);
  for (const [input, expected] of [
    ['biglieto', 'biglietto'],
    ['caffè', 'caffe'],
    ['x', ''],
    ['', 'abc'],
    ['stazione', 'stazione'],
    ['<script>', 'limone'],
  ]) {
    const difference = spellingDifference(input!, expected!);
    assert.equal(difference.map((p) => p.typed).join(''), input);
    assert.equal(difference.map((p) => p.expected).join(''), expected);
  }
});
