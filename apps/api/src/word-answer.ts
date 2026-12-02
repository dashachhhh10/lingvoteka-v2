/** Deterministic spelling checks against confirmed vocabulary; never calls AI. */
export function normalizeWordAnswer(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[’‘`ʼ]/g, "'")
    .replace(/\s*'\s*/g, "'")
    .trim()
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('it');
}

export function acceptedWordForms(term: string): string[] {
  let expanded = [term.trim()];
  // Explicit single-letter endings: stanco/a, ragazzo/a, including within a phrase.
  for (let pass = 0; pass < 3; pass += 1) {
    const next: string[] = [];
    for (const value of expanded) {
      const short = value.match(/(\p{L}*[aeoi])\/([aeoi])(?=\s|$)/u);
      if (!short) {
        next.push(value);
        continue;
      }
      next.push(value.replace(short[0], short[1]!));
      next.push(value.replace(short[0], short[1]!.slice(0, -1) + short[2]!));
    }
    expanded = next;
  }
  return [
    ...new Set(
      expanded
        .flatMap((value) => value.split(/\s*\/\s*/u))
        .map(normalizeWordAnswer)
        .filter(Boolean),
    ),
  ];
}

export type SpellingDifference = {
  kind: 'same' | 'missing' | 'extra' | 'replace';
  typed: string;
  expected: string;
};

export function spellingDifference(typed: string, expected: string): SpellingDifference[] {
  const a = [...typed],
    b = [...expected];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - end - 1] === b[b.length - end - 1]
  )
    end++;
  const left = a.slice(start, a.length - end),
    right = b.slice(start, b.length - end);
  const dp = Array.from({ length: left.length + 1 }, () => Array<number>(right.length + 1).fill(0));
  for (let i = left.length; i >= 0; i--)
    for (let j = right.length; j >= 0; j--) {
      if (i === left.length) dp[i]![j] = right.length - j;
      else if (j === right.length) dp[i]![j] = left.length - i;
      else
        dp[i]![j] =
          left[i] === right[j]
            ? dp[i + 1]![j + 1]!
            : 1 + Math.min(dp[i + 1]![j + 1]!, dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  const result: SpellingDifference[] = [];
  function push(kind: SpellingDifference['kind'], typed: string, expected: string) {
    if (!typed && !expected) return;
    const last = result[result.length - 1];
    if (last?.kind === kind) {
      last.typed += typed;
      last.expected += expected;
    } else result.push({ kind, typed, expected });
  }
  push('same', a.slice(0, start).join(''), b.slice(0, start).join(''));
  let i = 0,
    j = 0;
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      push('same', left[i++]!, right[j++]!);
    } else if (j < right.length && dp[i]![j] === 1 + dp[i]![j + 1]!) {
      push('missing', '', right[j++]!);
    } else if (i < left.length && dp[i]![j] === 1 + dp[i + 1]![j]!) {
      push('extra', left[i++]!, '');
    } else {
      push('replace', left[i++]!, right[j++]!);
    }
  }
  push('same', a.slice(a.length - end).join(''), b.slice(b.length - end).join(''));
  return result;
}
const distance = (a: string, b: string) =>
  spellingDifference(a, b).reduce(
    (n, part) =>
      n + (part.kind === 'same' ? 0 : Math.max([...part.typed].length, [...part.expected].length)),
    0,
  );

export function checkWordAnswer(
  term: string,
  answer: string,
  skipped = false,
  otherTerms: string[] = [],
) {
  const value = normalizeWordAnswer(answer);
  const forms = acceptedWordForms(term);
  // Keep malformed, manually entered terms from crashing an entire session.
  const primary = forms.length ? forms : [normalizeWordAnswer(term)];
  const candidates = [...new Set([...primary, ...otherTerms.flatMap(acceptedWordForms)])];
  const correct = !skipped && candidates.includes(value);
  // Incorrect answers are compared to this item's forms, not an unrelated synonym.
  const expected = correct
    ? value
    : [...primary].sort((a, b) => distance(value, a) - distance(value, b))[0]!;
  const stripAccent = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');
  const stripArticle = (text: string) =>
    text.replace(/^(?:il|lo|la|gli|le|i|un|uno|una)\s+|^(?:l|un)'/u, '');
  const message = correct
    ? primary.includes(value)
      ? 'Верно'
      : 'Верно — этот вариант тоже есть в твоём словаре'
    : skipped
      ? 'Посмотри ответ. К этому слову можно вернуться после занятия.'
      : stripAccent(value) === stripAccent(expected)
        ? 'Проверь ударение в выделенной букве.'
        : primary.some((form) => stripArticle(form) === value)
          ? 'Добавь артикль: в словаре слово сохранено вместе с ним.'
          : 'Сравни выделенные буквы с ответом из словаря.';
  return {
    correct,
    skipped,
    answer,
    expected,
    term,
    message,
    differences: spellingDifference(value, expected),
  };
}
