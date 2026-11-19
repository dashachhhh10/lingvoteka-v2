import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from './api';
import { ActionLink, Button } from './components/ui/button';
import { SelectField } from './components/ui/fields';
import { LearningFlashcard } from './LearningFlashcard';
import { wordCount, type WordFeedback, type WordPracticeSession } from './word-practice-types';

type Word = {
  id: string;
  term: string;
  translation: string;
  semanticTopic: string | null;
  partOfSpeech: string | null;
  materials: { material: { id: string; title: string; createdAt: string } }[];
};
const json = (body?: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const sessionPath = (id: string) => `/practice/words/${encodeURIComponent(id)}`;
const endpoint = (id: string) => `/api/word-practice/sessions/${encodeURIComponent(id)}`;

export function WordPracticeChooser() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const wordsQuery = useQuery({
    queryKey: ['vocabulary'],
    queryFn: () => api<Word[]>('/api/vocabulary'),
  });
  const latest = useQuery({
    queryKey: ['word-practice', 'latest'],
    queryFn: () => api<WordPracticeSession | null>('/api/word-practice/latest'),
  });
  const words = wordsQuery.data ?? [];
  const [mode, setMode] = useState<'writing' | 'material'>(
    params.has('materialId') ? 'material' : 'writing',
  );
  const [scope, setScope] = useState('all');
  const [count, setCount] = useState<'5' | 'all'>('5');
  const [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const startLock = useRef(false),
    request = useRef<{ signature: string; key: string } | null>(null);
  const fieldId = useId();
  const topics = useMemo(
    () =>
      [...new Set(words.map((word) => word.semanticTopic).filter((s): s is string => !!s))].sort(
        (a, b) => a.localeCompare(b, 'ru'),
      ),
    [wordsQuery.data],
  );
  const materials = useMemo(() => {
    const map = new Map<string, { id: string; title: string; createdAt: string; count: number }>();
    for (const word of words)
      for (const { material } of word.materials) {
        const current = map.get(material.id);
        map.set(material.id, { ...material, count: (current?.count ?? 0) + 1 });
      }
    return [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [wordsQuery.data]);
  const partsOfSpeech = [
    ...new Set(words.map((word) => word.partOfSpeech).filter((part): part is string => !!part)),
  ].sort((a, b) => a.localeCompare(b, 'ru'));
  const materialId = params.get('materialId');
  const selectedMaterial = materials.find((material) => material.id === materialId);
  const selectedWords =
    mode === 'material'
      ? words.filter((word) => word.materials.some((link) => link.material.id === materialId))
      : words.filter(
          (word) =>
            scope === 'all' ||
            (scope.startsWith('material:')
              ? word.materials.some((link) => link.material.id === scope.slice(9))
              : scope.startsWith('part:')
                ? word.partOfSpeech === scope.slice(5)
                : word.semanticTopic === scope.slice(6)),
        );
  const limit =
    mode === 'material' || count === 'all'
      ? selectedWords.length
      : Math.min(5, selectedWords.length);
  function selectMaterial(id: string | null) {
    const next = new URLSearchParams(params);
    if (id) next.set('materialId', id);
    else next.delete('materialId');
    next.set('tab', 'words');
    setParams(next);
    setError('');
  }
  async function start(writingOnly = false) {
    if (startLock.current || !selectedWords.length) return;
    startLock.current = true;
    setPending(true);
    setError('');
    const payload = {
      mode: writingOnly ? 'writing' : mode,
      mixed: mode === 'material' && !writingOnly,
      limit: mode === 'material' ? 'all' : count === 'all' ? 'all' : 5,
      ...(mode === 'material' && materialId
        ? { materialId }
        : scope.startsWith('material:')
          ? { materialId: scope.slice(9) }
          : scope.startsWith('topic:')
            ? { topic: scope.slice(6) }
            : scope.startsWith('part:')
              ? { partOfSpeech: scope.slice(5) }
              : {}),
    };
    const signature = JSON.stringify(payload);
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() };
    try {
      const session = await api<WordPracticeSession>(
        '/api/word-practice/sessions',
        json({ ...payload, requestKey: request.current.key }),
      );
      navigate(sessionPath(session.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось начать тренировку.');
    } finally {
      setPending(false);
      startLock.current = false;
    }
  }
  if (wordsQuery.isPending)
    return (
      <p className="page-vine-loading py-8 text-sm text-muted" role="status">
        Загружаем слова…
      </p>
    );
  if (wordsQuery.isError)
    return (
      <div className="py-8" role="alert">
        <p className="mb-4 text-muted">Не удалось загрузить слова. Проверь соединение.</p>
        <Button variant="secondary" onClick={() => void wordsQuery.refetch()}>
          Попробовать снова
        </Button>
      </div>
    );
  if (!words.length)
    return (
      <section className="py-8">
        <h2 className="mb-3 text-2xl font-medium">Сначала добавим слова</h2>
        <p className="mb-6 max-w-xl text-sm text-muted">
          Сохрани слова из материала или добавь их в словарь вручную — затем появится тренировка.
        </p>
        <ActionLink icon="plus" to="/materials/new">
          Добавить материал
        </ActionLink>
      </section>
    );
  return (
    <>
      <div className="grid gap-6 py-5 lg:grid-cols-[.9fr_1.1fr] lg:gap-10">
        <section>
          <p className="max-w-md text-sm leading-relaxed text-muted">
            Когда перевод знаком, попробуй вспомнить слово самостоятельно.
          </p>
          <div className="mt-3" role="group" aria-label="Режим занятия">
            {(
              [
                {
                  value: 'writing',
                  title: 'Написать слова',
                  detail: 'Переведи слово с русского на итальянский.',
                },
                {
                  value: 'material',
                  title: 'Закрепить материал',
                  detail: 'Карточки, написание и выбор перевода — вперемешку.',
                },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={mode === item.value}
                disabled={pending}
                className="flex min-h-14 w-full items-center justify-between gap-4 border-b border-line py-3 text-left"
                onClick={() => {
                  setMode(item.value);
                  setError('');
                }}
              >
                <span>
                  <strong className="block text-base font-semibold">{item.title}</strong>
                  <span className="mt-1 block text-sm text-muted">{item.detail}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`grid size-7 shrink-0 place-items-center rounded-full border ${mode === item.value ? 'border-action bg-action text-action-ink' : 'border-line'}`}
                >
                  {mode === item.value && (
                    <svg
                      className="size-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="m5 12 4 4L19 6" />
                    </svg>
                  )}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">
            Свободная тренировка — расписание карточек не меняется.
          </p>
        </section>
        <section className="min-w-0" aria-labelledby={`${fieldId}-title`}>
          <h2 id={`${fieldId}-title`} className="mb-3 mt-0 text-xl font-semibold">
            {mode === 'writing'
              ? 'Какие слова повторим?'
              : (selectedMaterial?.title ?? 'Выбери материал')}
          </h2>
          {mode === 'writing' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
                <div className="min-w-0">
                  <label className="mb-2 block text-sm" htmlFor={`${fieldId}-set`}>
                    Набор слов
                  </label>
                  <SelectField
                    id={`${fieldId}-set`}
                    value={scope}
                    disabled={pending}
                    onChange={(e) => setScope(e.target.value)}
                  >
                    <option value="all">Весь словарь</option>
                    <optgroup label="По части речи">
                      {partsOfSpeech.map((part) => (
                        <option key={part} value={`part:${part}`}>
                          {part}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="По теме">
                      {topics.map((topic) => (
                        <option key={topic} value={`topic:${topic}`}>
                          {topic}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="По материалу">
                      {materials.map((material) => (
                        <option key={material.id} value={`material:${material.id}`}>
                          {material.title}
                        </option>
                      ))}
                    </optgroup>
                  </SelectField>
                </div>
                <div>
                  <label className="mb-2 block text-sm" htmlFor={`${fieldId}-count`}>
                    Сколько слов
                  </label>
                  <SelectField
                    id={`${fieldId}-count`}
                    disabled={pending}
                    value={count}
                    onChange={(e) => setCount(e.target.value as '5' | 'all')}
                  >
                    <option value="5">До 5 слов</option>
                    <option value="all">Все {selectedWords.length}</option>
                  </SelectField>
                </div>
              </div>
              <WordPreview words={selectedWords} />
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Button disabled={pending || !limit} onClick={() => void start()}>
                  {pending ? 'Начинаем…' : 'Начать тренировку'}
                </Button>
                <span className="text-sm text-muted">{wordCount(limit)}</span>
              </div>
            </>
          ) : selectedMaterial ? (
            <>
              <button
                className="mb-3 text-sm text-muted underline underline-offset-4"
                disabled={pending}
                onClick={() => selectMaterial(null)}
              >
                Другой материал
              </button>
              <p className="mb-4 text-sm text-muted">
                Форматы чередуются. Каждое слово — одно задание, сложные слова можно повторить в
                конце.
              </p>
              {new Set(selectedWords.map((word) => word.translation.trim().toLocaleLowerCase('ru')))
                .size < 2 && (
                <p className="mb-4 text-xs text-muted">
                  Для выбора перевода нужны два разных значения. Пока доступны карточки и написание.
                </p>
              )}
              <WordPreview words={selectedWords} />
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Button disabled={pending || !limit} onClick={() => void start()}>
                  {pending ? 'Начинаем…' : 'Начать тренировку'}
                </Button>
                <span className="text-sm text-muted">{wordCount(limit)}</span>
              </div>
              <Button
                className="mt-3"
                variant="ghost"
                disabled={pending}
                onClick={() => void start(true)}
              >
                Только написать слова
              </Button>
            </>
          ) : materials.length ? (
            <div>
              {materials.map((material) => (
                <button
                  type="button"
                  key={material.id}
                  className="flex min-h-16 w-full items-center justify-between gap-4 border-b border-line py-3 text-left"
                  onClick={() => selectMaterial(material.id)}
                >
                  <span className="min-w-0 break-words font-medium">{material.title}</span>
                  <span className="shrink-0 text-xs text-muted">{wordCount(material.count)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Пока нет материалов с сохранёнными словами. Можно потренироваться с общим словарём.
            </p>
          )}
          {materialId && !selectedMaterial && mode === 'material' && (
            <p className="mt-4 text-sm text-muted">
              Этот материал пока не содержит доступных слов. Проверь, что слова сохранены.
            </p>
          )}
          {error && (
            <p className="form-message error" role="alert">
              {error}
            </p>
          )}
        </section>
      </div>
      {latest.data && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line py-4 text-sm">
          <span className="text-muted">
            {latest.data.phase === 'complete'
              ? 'Последняя тренировка'
              : 'Есть незавершённая тренировка'}
            {latest.data.materialTitle ? ` · ${latest.data.materialTitle}` : ''}
          </span>
          <Link
            className="font-medium underline underline-offset-4"
            to={sessionPath(latest.data.id)}
          >
            {latest.data.phase === 'complete' ? 'Результат и сложные слова' : 'Продолжить'}
          </Link>
        </div>
      )}
    </>
  );
}
function WordPreview({ words }: { words: Pick<Word, 'id' | 'term' | 'translation'>[] }) {
  return (
    <details className="mt-4 border-b border-line pb-4">
      <summary className="cursor-pointer text-sm text-muted">
        Посмотреть слова · {words.length}
      </summary>
      <div className="mt-2 max-h-64 overflow-y-auto">
        {words.map((word) => (
          <div
            key={word.id}
            className="flex flex-wrap justify-between gap-x-5 gap-y-1 border-b border-line py-3"
          >
            <span lang="it" className="break-words font-medium">
              {word.term}
            </span>
            <span className="text-sm text-muted">{word.translation}</span>
          </div>
        ))}
      </div>
    </details>
  );
}

export function WordPracticeSessionPage() {
  const { sessionId = '' } = useParams();
  return <WordPracticeSession key={sessionId} sessionId={sessionId} />;
}
function WordPracticeSession({ sessionId }: { sessionId: string }) {
  const navigate = useNavigate(),
    queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['word-practice', sessionId],
    queryFn: () => api<WordPracticeSession>(endpoint(sessionId)),
    refetchOnWindowFocus: false,
  });
  const session = query.data;
  const [answer, setAnswer] = useState(''),
    [feedback, setFeedback] = useState<WordFeedback | null>(null);
  const [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    repeatKey = useRef(crypto.randomUUID());
  const heading = useRef<HTMLHeadingElement>(null),
    next = useRef<HTMLButtonElement>(null);
  const answerId = useId();
  useEffect(() => {
    setAnswer('');
    setFeedback(null);
    setError('');
  }, [sessionId]);
  useEffect(() => {
    if (feedback) next.current?.focus();
    else {
      heading.current?.focus({ preventScroll: true });
      heading.current
        ?.closest<HTMLElement>('[data-practice-scroll]')
        ?.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [session?.current?.id, session?.phase, feedback]);
  async function command(path: string, body?: unknown): Promise<void> {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError('');
    try {
      const updated = await api<WordPracticeSession>(endpoint(sessionId) + path, json(body));
      queryClient.setQueryData(['word-practice', sessionId], updated);
      void queryClient.invalidateQueries({ queryKey: ['word-practice', 'latest'] });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Не удалось сохранить действие. Попробуй снова.',
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  async function check(skip = false, optionId?: string) {
    if (lock.current || !session?.current || feedback || (!skip && !optionId && !answer.trim()))
      return;
    lock.current = true;
    setPending(true);
    setError('');
    try {
      const checked = await api<{ session: WordPracticeSession; feedback: WordFeedback }>(
        `${endpoint(sessionId)}/answers/${session.current.id}`,
        json(skip ? { skip: true } : optionId ? { optionId } : { answer }),
      );
      setFeedback(checked.feedback);
      queryClient.setQueryData(['word-practice', sessionId], checked.session);
      void queryClient.invalidateQueries({ queryKey: ['word-practice', 'latest'] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось проверить ответ.');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  async function repeat() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError('');
    try {
      const updated = await api<WordPracticeSession>(
        '/api/word-practice/sessions',
        json({
          mode: 'writing',
          limit: 'all',
          repeatSessionId: sessionId,
          requestKey: repeatKey.current,
        }),
      );
      repeatKey.current = crypto.randomUUID();
      navigate(sessionPath(updated.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось начать повтор.');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  if (query.isPending)
    return (
      <p className="page-vine-loading py-8 text-muted" role="status">
        Загружаем тренировку…
      </p>
    );
  if (!session)
    return (
      <div role="alert">
        <p className="mb-4 text-muted">
          {query.error instanceof Error ? query.error.message : 'Тренировка недоступна.'}
        </p>
        <div className="flex flex-wrap gap-4">
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Попробовать снова
          </Button>
          <ActionLink to="/practice">К выбору практики</ActionLink>
        </div>
      </div>
    );
  const kind =
    feedback?.kind ?? session.current?.kind ?? (session.phase === 'cards' ? 'card' : 'writing');
  const answering =
    !!feedback || session.phase === 'writing' || (session.phase === 'mixed' && kind !== 'card');
  const isChoice = answering && kind === 'choice';
  const isWriting = answering && !isChoice;
  const completed = session.phase === 'complete' && !feedback;
  const difficult = session.results.filter((item) => item.difficult);
  const progress = session.mixed
    ? session.done - (feedback ? 1 : 0)
    : isWriting
      ? session.writingDone - (feedback ? 1 : 0)
      : session.cardsDone;
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/practice?tab=words" className="text-sm text-muted underline underline-offset-4">
          ← К выбору практики
        </Link>
        {!completed && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setFeedback(null);
              void command('/finish');
            }}
          >
            Завершить занятие
          </Button>
        )}
      </div>
      {session.mode === 'material' && !session.mixed && (
        <ol aria-label="Этапы занятия" className="mb-6 flex flex-wrap gap-2 text-xs">
          {['Карточки', 'Задания', 'Результат'].map((label, index) => (
            <li
              key={label}
              aria-current={
                (index === 0 && session.phase === 'cards') ||
                (index === 1 && isWriting) ||
                (index === 2 && completed)
                  ? 'step'
                  : undefined
              }
              className="rounded-full border border-line px-3 py-1 aria-[current=step]:border-action aria-[current=step]:bg-olive-soft"
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>
      )}
      {session.materialTitle && (
        <p className="mb-3 break-words text-sm text-muted">{session.materialTitle}</p>
      )}
      <h1
        ref={heading}
        tabIndex={-1}
        className="mb-4 text-2xl font-medium tracking-tight sm:text-3xl"
      >
        {completed
          ? 'Занятие завершено'
          : isChoice
            ? 'Выбери перевод'
            : isWriting
              ? 'Напиши по-итальянски'
              : session.phase === 'bridge'
                ? 'Теперь напиши слова'
                : 'Вспомни перевод'}
      </h1>
      {error && (
        <p className="form-message error" role="alert">
          {error}
        </p>
      )}
      {query.isError && session && (
        <p role="alert" className="mb-4 text-sm text-muted">
          Не удалось обновить занятие.{' '}
          <button className="underline" onClick={() => void query.refetch()}>
            Повторить загрузку
          </button>
        </p>
      )}
      {!feedback &&
        (session.phase === 'cards' || (session.phase === 'mixed' && kind === 'card')) &&
        session.current && (
          <>
            <SessionProgress done={progress} total={session.total} />
            <LearningFlashcard
              key={session.current.id}
              term={session.current.term!}
              translation={session.current.translation!}
              example={session.current.example}
              pending={pending}
              onRate={(rating) => void command(`/cards/${session.current!.id}`, { rating })}
            />
          </>
        )}
      {session.phase === 'bridge' && !feedback && (
        <>
          <p className="mb-4 text-muted">
            Карточки пройдены. Попробуй написать эти же слова самостоятельно.
          </p>
          <p className="mb-6 text-sm text-muted">
            «Не знаю» и «Трудно» будут в результате занятия — без возврата в очередь.
          </p>
          <div className="flex flex-wrap gap-4">
            <Button disabled={pending} onClick={() => void command('/continue')}>
              Перейти к заданиям
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => void command('/finish')}>
              Закончить на карточках
            </Button>
          </div>
        </>
      )}
      {isWriting && (
        <>
          <SessionProgress done={progress} total={session.total} />
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-8">
            <p className="mb-3 text-sm text-muted">
              {feedback?.partOfSpeech ?? session.current?.partOfSpeech ?? 'Слово из твоего словаря'}
              {(feedback?.multipleForms ?? session.current?.multipleForms)
                ? ' · любая сохранённая форма'
                : ''}
            </p>
            <h2 className="mb-6 break-words text-3xl font-medium tracking-tight sm:text-4xl">
              {feedback?.translation ?? session.current?.translation}
            </h2>
            <form
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                void check();
              }}
            >
              <label className="mb-2 block text-sm font-medium" htmlFor={answerId}>
                Твой ответ на итальянском
              </label>
              <input
                id={answerId}
                className="control-field !rounded-2xl !px-5 !py-4 !text-2xl"
                lang="it"
                value={feedback?.answer ?? answer}
                onChange={(e) => setAnswer(e.target.value)}
                readOnly={pending || !!feedback}
                disabled={pending}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={160}
                placeholder="Введи слово"
                aria-invalid={!!feedback && !feedback.correct}
                aria-describedby={`${answerId}-help`}
              />
              <p id={`${answerId}-help`} className="mt-3 text-xs text-muted">
                С артиклем, если он есть в словаре. Регистр и вид апострофа не важны.
              </p>
              {!feedback && (
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <Button type="submit" disabled={pending || !answer.trim()}>
                    {pending ? 'Проверяем…' : 'Проверить'}
                  </Button>
                  <Button variant="ghost" disabled={pending} onClick={() => void check(true)}>
                    Не помню
                  </Button>
                </div>
              )}
            </form>
            {feedback && (
              <>
                <div
                  className={`mt-5 rounded-xl p-5 ${feedback.correct ? 'bg-olive-soft' : 'bg-lemon-soft'}`}
                  role="status"
                >
                  <h3 className="mb-2 text-base font-semibold">
                    {feedback.correct
                      ? 'Верно'
                      : feedback.skipped
                        ? 'Давай вспомним'
                        : 'Пока не совпало'}
                  </h3>
                  <p className="text-sm">{feedback.message === 'Верно' ? '' : feedback.message}</p>
                  <p className="my-3 break-words text-2xl font-medium" lang="it">
                    {feedback.correct || feedback.skipped
                      ? feedback.term
                      : feedback.differences.map((part, index) => (
                          <span key={index}>
                            {part.kind === 'same' ? (
                              part.expected
                            ) : (
                              <>
                                {part.typed && (
                                  <del className="text-[var(--error)]">{part.typed}</del>
                                )}
                                {part.expected && (
                                  <ins className="text-olive underline underline-offset-4">
                                    {part.expected}
                                  </ins>
                                )}
                              </>
                            )}
                          </span>
                        ))}
                  </p>
                  {!feedback.correct && !feedback.skipped && (
                    <p className="text-sm">
                      Ответ из словаря: <strong lang="it">{feedback.term}</strong>
                    </p>
                  )}
                  {feedback.example && (
                    <p className="mt-3 text-sm text-muted" lang="it">
                      {feedback.example}
                    </p>
                  )}
                </div>
                <Button
                  ref={next}
                  className="mt-6"
                  onClick={() => {
                    setFeedback(null);
                    setAnswer('');
                  }}
                >
                  {session.phase === 'complete'
                    ? 'Посмотреть результат'
                    : session.mixed
                      ? 'Следующее задание'
                      : 'Следующее слово'}
                </Button>
              </>
            )}
          </section>
        </>
      )}
      {isChoice && (
        <>
          <SessionProgress done={progress} total={session.total} />
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-8">
            <h2
              lang="it"
              className="mb-6 break-words text-3xl font-medium tracking-tight sm:text-4xl"
            >
              {feedback?.term ?? session.current?.term}
            </h2>
            {!feedback ? (
              <div className="grid gap-3" role="group" aria-label="Варианты перевода">
                {session.current?.options?.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    disabled={pending}
                    className="min-h-14 rounded-xl border border-line px-5 py-3 text-left text-base transition-colors hover:bg-olive-soft disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
                    onClick={() => void check(false, option.id)}
                  >
                    {option.label}
                  </button>
                ))}
                <Button variant="ghost" disabled={pending} onClick={() => void check(true)}>
                  Не помню
                </Button>
              </div>
            ) : (
              <>
                <div
                  role="status"
                  className={`rounded-xl p-5 ${feedback.correct ? 'bg-olive-soft' : 'bg-lemon-soft'}`}
                >
                  <h3 className="mb-3 text-base font-semibold">
                    {feedback.correct ? 'Верно' : 'Давай запомним'}
                  </h3>
                  <p className="mb-3 break-words text-2xl font-medium">{feedback.expected}</p>
                  {!feedback.correct && feedback.answer && (
                    <p className="text-sm">Твой выбор: {feedback.answer}</p>
                  )}
                  {feedback.message !== 'Верно' && (
                    <p className="mt-3 text-sm">{feedback.message}</p>
                  )}
                  {feedback.example && (
                    <p lang="it" className="mt-3 text-sm text-muted">
                      {feedback.example}
                    </p>
                  )}
                </div>
                <Button
                  ref={next}
                  className="mt-6"
                  onClick={() => {
                    setFeedback(null);
                    setAnswer('');
                  }}
                >
                  {session.phase === 'complete' ? 'Посмотреть результат' : 'Следующее задание'}
                </Button>
              </>
            )}
          </section>
        </>
      )}
      {completed && (
        <>
          <p className="text-muted">
            {session.total
              ? 'Выбери, повторить сложные слова или перейти к другому набору.'
              : 'Слова этого занятия были удалены. Можно выбрать другой набор.'}
          </p>
          <dl className="my-7 flex flex-wrap gap-x-10 gap-y-4 border-y border-line py-5">
            {session.mode === 'material' && (
              <div>
                <dt className="text-sm text-muted">Карточки</dt>
                <dd className="mt-1 text-xl font-medium">
                  {session.mixed ? session.cardsDone : `${session.cardsDone} / ${session.total}`}
                </dd>
              </div>
            )}
            {(!session.mixed || session.writingDone > 0) && (
              <div>
                <dt className="text-sm text-muted">Написано верно</dt>
                <dd className="mt-1 text-xl font-medium">
                  {session.writingDone
                    ? `${session.writingCorrect} / ${session.writingDone}`
                    : 'Задания не проходили'}
                </dd>
              </div>
            )}
            {session.choiceDone > 0 && (
              <div>
                <dt className="text-sm text-muted">Переводов выбрано верно</dt>
                <dd className="mt-1 text-xl font-medium">
                  {session.choiceCorrect} / {session.choiceDone}
                </dd>
              </div>
            )}
          </dl>
          <h2 className="mb-2 text-xl font-semibold">Слова для закрепления · {difficult.length}</h2>
          <p className="mb-4 text-sm text-muted">
            Трудные карточки и ошибки в ответах. Результат сохранён в аккаунте.
          </p>
          {difficult.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-line py-4"
            >
              <span>
                <strong className="block break-words font-medium" lang="it">
                  {item.term}
                </strong>
                <span className="text-sm text-muted">{item.translation}</span>
              </span>
              <span className="max-w-sm break-words text-sm text-muted">
                {item.correct === false
                  ? item.skipped
                    ? 'Не помню'
                    : `${item.kind === 'choice' ? 'Твой выбор' : 'Твой ответ'}: ${item.answer}`
                  : item.cardRating === 1
                    ? 'Не знаю'
                    : 'Трудно'}
              </span>
            </div>
          ))}
          {!difficult.length && (
            <p className="rounded-xl bg-olive-soft p-5 text-sm">
              {session.writingDone || session.cardsDone || session.choiceDone
                ? 'В пройденной части занятия нет сложных слов.'
                : 'Заданий пока не было.'}
            </p>
          )}
          <div className="mt-7 flex flex-wrap gap-4">
            {difficult.length > 0 && (
              <Button disabled={pending} onClick={() => void repeat()}>
                {pending ? 'Начинаем…' : 'Написать сложные слова ещё раз'}
              </Button>
            )}
            <ActionLink variant="secondary" to="/practice?tab=words">
              Выбрать другой набор
            </ActionLink>
            {session.materialId && (
              <ActionLink variant="ghost" to={`/materials/${session.materialId}`}>
                К материалу
              </ActionLink>
            )}
          </div>
        </>
      )}
    </div>
  );
}
function SessionProgress({ done, total }: { done: number; total: number }) {
  return (
    <div className="mb-7">
      <p className="mb-3 text-right text-sm tabular-nums text-muted">
        {Math.min(done + 1, total)} / {total}
      </p>
      <div
        role="progressbar"
        aria-label="Пройдено слов"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.max(0, done)}
        className="h-1 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full bg-action transition-[width] motion-reduce:transition-none"
          style={{ width: `${total ? (Math.max(0, done) / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}
