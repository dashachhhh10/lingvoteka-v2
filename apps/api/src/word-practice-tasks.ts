import { normalizeWordAnswer } from './word-answer.js';

type Word = { id: string; translation: string; partOfSpeech: string | null };
export type TranslationOption = { id: string; label: string };
export function shuffle<T>(values: readonly T[], random = Math.random): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
function meanings(text: string) {
  return new Set([text, ...text.split(/[,;/]/u)].map(normalizeWordAnswer).filter(Boolean));
}
/** Distractors come only from this owner's confirmed words; overlapping meanings are excluded. */
export function translationOptions(
  word: Word,
  pool: Word[],
  random = Math.random,
): TranslationOption[] {
  const used = meanings(word.translation);
  const options = [{ id: word.id, label: word.translation }];
  const candidates = shuffle(pool, random).sort(
    (a, b) =>
      Number(b.partOfSpeech === word.partOfSpeech) - Number(a.partOfSpeech === word.partOfSpeech),
  );
  for (const candidate of candidates) {
    if (candidate.id === word.id) continue;
    const keys = meanings(candidate.translation);
    if (!keys.size || [...keys].some((key) => used.has(key))) continue;
    options.push({ id: candidate.id, label: candidate.translation });
    for (const key of keys) used.add(key);
    if (options.length === 4) break;
  }
  return options.length >= 2 ? shuffle(options, random) : [];
}
/** One task per word, balanced shuffled formats instead of sequential learning phases. */
export function mixedTasks(words: Word[], random = Math.random) {
  const ordered = shuffle(words, random);
  const formats = ['card', 'writing', 'choice'] as const;
  let bag: (typeof formats)[number][] = [];
  return ordered.map((word, position) => {
    if (!bag.length) bag = shuffle(formats, random);
    let kind = bag.pop()!;
    const choices = kind === 'choice' ? translationOptions(word, words, random) : [];
    if (kind === 'choice' && !choices.length) kind = 'writing';
    return { vocabItemId: word.id, position, kind, ...(choices.length ? { choices } : {}) };
  });
}
