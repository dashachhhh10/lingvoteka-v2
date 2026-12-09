import { useRef, useState, type PointerEvent, type Ref } from 'react';
import './lesson-preview.css';

const example = [
  { before: 'Al ', match: 'mercato', after: ' c’è Giulia.', word: 'mercato', translation: 'рынок' },
  { before: 'Compra due ', match: 'limoni', after: '.', word: 'limone', translation: 'лимон' },
  {
    before: 'Prende anche dei ',
    match: 'pomodori',
    after: '.',
    word: 'pomodoro',
    translation: 'помидор',
  },
  {
    before: '',
    match: 'I pomodori',
    after: ' sono maturi.',
    word: 'Артикли',
    translation: 'Правило и упражнения',
    grammar: true,
  },
];

function Spider({ spiderRef }: { spiderRef: Ref<HTMLSpanElement> }) {
  return (
    <span ref={spiderRef} className="lesson-preview-spider" aria-hidden="true">
      <span className="lesson-preview-legs">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="lesson-preview-legs lesson-preview-legs-right">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="lesson-preview-spider-body" />
    </span>
  );
}

export function LessonPreview() {
  const spiderRef = useRef<HTMLSpanElement>(null);
  const [found, setFound] = useState<string[]>([]);

  function findWord(word: string) {
    if (found.includes(word)) return;
    setFound((previous) => (previous.includes(word) ? previous : [...previous, word]));
  }

  function moveSpider(x: number, y: number) {
    const spider = spiderRef.current;
    const track = spider?.parentElement;
    const firstRow = track?.firstElementChild;
    if (!spider || !track || !firstRow) return;

    const bounds = track.getBoundingClientRect();
    const size = spider.offsetWidth;
    const center = bounds.left + bounds.width / 2;
    const reach = Math.max(0, (bounds.width - size) / 2);
    const rowCenter = firstRow.getBoundingClientRect().height / 2;
    const offsetX = Math.min(reach, Math.max(-reach, x - center));
    const offsetY = Math.min(bounds.height - size / 2, Math.max(size / 2, y - bounds.top));
    spider.style.setProperty('--pointer-x', `${offsetX}px`);
    spider.style.setProperty('--pointer-y', `${offsetY - rowCenter}px`);
  }

  function trackPointer(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    const { clientX, clientY } = event;
    moveSpider(clientX, clientY);
    const line = document.elementFromPoint(clientX, clientY)?.closest('[data-lesson-line]');
    if (!line || !event.currentTarget.contains(line)) return;
    const word = line.getAttribute('data-lesson-line');
    if (word) findWord(word);
  }

  return (
    <figure className="mt-6 rounded-card border border-line bg-olive-soft p-3 sm:p-6 lg:p-8">
      <p className="mb-4 text-sm leading-relaxed text-muted">
        Наведи курсор на строку или коснись её, чтобы увидеть результат разбора.
      </p>
      <div className="lesson-preview-grid mb-3 items-end text-xs font-semibold sm:text-sm">
        <p className="col-start-1 truncate font-mono text-muted">al-mercato.txt</p>
        <p className="col-start-3 text-ink">Черновик разбора</p>
      </div>
      <div className="lesson-preview-grid lesson-preview-scene" onPointerMove={trackPointer}>
        <div className="col-start-1 rounded-control border border-line bg-surface" lang="it">
          {example.map(({ before, match, after, word }, index) => (
            <button
              key={word}
              type="button"
              data-lesson-line={word}
              data-found={found.includes(word)}
              aria-controls={`lesson-preview-result-${index}`}
              className="lesson-preview-row flex w-full cursor-pointer items-center rounded-control px-2.5 py-2 text-start text-sm leading-snug sm:px-5 sm:text-lg"
              onClick={(event) => {
                if (event.detail > 0) {
                  const bounds = event.currentTarget.getBoundingClientRect();
                  moveSpider(bounds.right, bounds.top + bounds.height / 2);
                }
                findWord(word);
              }}
            >
              <span>
                {before}
                <mark className="lesson-preview-match rounded-sm font-semibold text-ink">
                  {match}
                </mark>
                {after}
              </span>
            </button>
          ))}
        </div>
        <div className="relative col-start-2" aria-hidden="true">
          {example.map(({ word }) => (
            <div key={word} className="lesson-preview-row flex items-center">
              <span
                className="lesson-preview-thread w-full border-t border-dashed border-olive/55"
                data-found={found.includes(word)}
              />
            </div>
          ))}
          <Spider spiderRef={spiderRef} />
        </div>
        <dl className="col-start-3" aria-live="polite">
          {example.map(({ word, translation, grammar }, index) => {
            const isFound = found.includes(word);
            return (
              <div key={word} className="lesson-preview-row flex items-center">
                <div
                  className="lesson-preview-slot w-full rounded-control border border-line text-sm sm:text-lg"
                  data-found={isFound}
                >
                  <div
                    id={`lesson-preview-result-${index}`}
                    aria-hidden={!isFound}
                    className={`lesson-preview-word rounded-control px-2.5 py-2 sm:px-5 sm:py-3 ${grammar ? 'bg-lemon-soft' : 'bg-surface'}`}
                  >
                    <dt
                      lang={grammar ? 'ru' : 'it'}
                      className="font-display font-bold leading-tight"
                    >
                      {word}
                    </dt>
                    <dd className="mt-0.5 text-xs leading-snug text-muted sm:text-sm">
                      {translation}
                    </dd>
                  </div>
                </div>
              </div>
            );
          })}
        </dl>
      </div>
      <figcaption className="mt-4 text-sm leading-relaxed text-muted">
        После проверки слова попадут в словарь, а грамматические темы — в теорию и упражнения.
      </figcaption>
    </figure>
  );
}
