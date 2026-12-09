import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
];

function Spider() {
  return (
    <span className="lesson-preview-spider" aria-hidden="true">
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
  const sceneRef = useRef<HTMLDivElement>(null);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio < 0.6) return;
        setAnimate(true);
        observer.disconnect();
      },
      { threshold: 0.6 },
    );
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);

  return (
    <figure className="mt-6 rounded-card border border-line bg-olive-soft p-3 sm:p-6 lg:p-8">
      <div className="lesson-preview-grid mb-3 items-end text-xs font-semibold sm:text-sm">
        <p className="col-start-1 truncate font-mono text-muted">al-mercato.txt</p>
        <p className="col-start-3 text-ink">Черновик разбора</p>
      </div>
      <div
        ref={sceneRef}
        data-animate={animate}
        className="lesson-preview-grid lesson-preview-scene"
      >
        <div
          className="col-start-1 row-start-1 rounded-control border border-line bg-surface"
          aria-hidden="true"
        />
        <div className="relative col-start-1 row-start-1" lang="it">
          {example.map(({ before, match, after }, index) => (
            <p
              key={match}
              className="lesson-preview-row flex items-center px-2.5 text-sm leading-snug sm:px-5 sm:text-lg"
              style={{ '--found-at': `${800 + index * 1300}ms` } as CSSProperties}
            >
              <span>
                {before}
                <mark className="lesson-preview-match rounded-sm font-semibold text-ink">
                  {match}
                </mark>
                {after}
              </span>
            </p>
          ))}
        </div>
        <div className="relative col-start-2 row-start-1" aria-hidden="true">
          {example.map(({ match }, index) => (
            <div key={match} className="lesson-preview-row flex items-center">
              <span
                className="lesson-preview-thread w-full border-t border-dashed border-olive/55"
                style={{ '--found-at': `${800 + index * 1300}ms` } as CSSProperties}
              />
            </div>
          ))}
          <Spider />
        </div>
        <dl className="col-start-3 row-start-1">
          {example.map(({ word, translation }, index) => (
            <div key={word} className="lesson-preview-row flex items-center">
              <div
                className="lesson-preview-word w-full rounded-control border border-line bg-surface px-2.5 py-2 sm:px-5 sm:py-3"
                style={{ '--found-at': `${800 + index * 1300}ms` } as CSSProperties}
              >
                <dt lang="it" className="font-display text-sm font-bold leading-tight sm:text-lg">
                  {word}
                </dt>
                <dd className="mt-0.5 text-xs leading-snug text-muted sm:text-sm">{translation}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
      <figcaption className="mt-4 text-sm leading-relaxed text-muted">
        Проверь перевод и сохрани нужные слова. Из них появятся карточки для повторения.
      </figcaption>
    </figure>
  );
}
