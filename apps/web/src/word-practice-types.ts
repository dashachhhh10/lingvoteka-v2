export type WordPracticeSession = {
  id: string;
  mode: 'writing' | 'material';
  phase: 'cards' | 'bridge' | 'writing' | 'mixed' | 'complete';
  mixed: boolean;
  materialId: string | null;
  materialTitle: string | null;
  updatedAt: string;
  total: number;
  done: number;
  cardsDone: number;
  writingDone: number;
  writingCorrect: number;
  choiceDone: number;
  choiceCorrect: number;
  current: {
    id: string;
    kind: 'card' | 'writing' | 'choice';
    translation?: string;
    options?: { id: string; label: string }[];
    partOfSpeech: string | null;
    multipleForms: boolean;
    term?: string;
    example?: string | null;
  } | null;
  results: {
    id: string;
    vocabItemId: string;
    kind: string;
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
  kind: 'writing' | 'choice';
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
