export type WordPracticeSession = {
  id: string;
  mode: 'writing' | 'material';
  phase: 'cards' | 'bridge' | 'writing' | 'complete';
  materialId: string | null;
  materialTitle: string | null;
  updatedAt: string;
  total: number;
  cardsDone: number;
  writingDone: number;
  writingCorrect: number;
  current: {
    id: string;
    translation: string;
    partOfSpeech: string | null;
    multipleForms: boolean;
    term?: string;
    example?: string | null;
  } | null;
  results: {
    id: string;
    vocabItemId: string;
    term: string;
    translation: string;
    cardRating: number | null;
    answer: string | null;
    correct: boolean | null;
    skipped: boolean;
    difficult: boolean;
  }[];
};
export type WordFeedback = {
  translation: string;
  partOfSpeech: string | null;
  multipleForms: boolean;
  correct: boolean;
  skipped: boolean;
  answer: string;
  expected: string;
  term: string;
  message: string;
  example: string | null;
  differences: {
    kind: 'same' | 'missing' | 'extra' | 'replace';
    typed: string;
    expected: string;
  }[];
};
export const wordCount = (n: number) =>
  `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'слово' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'слова' : 'слов'}`;
