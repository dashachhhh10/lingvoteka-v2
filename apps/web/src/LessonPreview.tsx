import { useEffect, useRef, useState, type UIEvent } from 'react';
import './lesson-preview.css';

const cards = [
  {
    label: 'Урок',
    title: 'На рынке в Палермо',
    tone: 'bg-surface',
    body: (
      <p lang="it">
        Giulia compra due <strong>limoni</strong> al mercato. I limoni sono dolci.
      </p>
    ),
    detail: 'al-mercato.txt',
  },
  {
    label: 'Разбор',
    title: 'Слова и грамматика',
    tone: 'bg-olive-soft',
    body: (
      <ul className="space-y-1">
        <li>
          <strong lang="it">limone</strong> — лимон
        </li>
        <li>
          <strong lang="it">i</strong> — артикль во множественном числе
        </li>
      </ul>
    ),
    detail: 'Проверь черновик перед сохранением.',
  },
  {
    label: 'Повторение',
    title: 'Словарь и карточки',
    tone: 'bg-lemon-soft',
    body: (
      <p>
        <strong lang="it">limone</strong> — лимон
      </p>
    ),
    detail: 'Вспомни перевод, затем переверни карточку.',
  },
  {
    label: 'Практика',
    title: 'Слова и артикли',
    tone: 'bg-surface',
    body: (
      <ul className="space-y-1">
        <li>Напиши «лимон» по-итальянски.</li>
        <li>
          Вставь артикль <strong lang="it">___ limoni sono dolci.</strong>
        </li>
      </ul>
    ),
    detail: 'Ответы проверяются в упражнениях.',
  },
];

function scrollToCard(track: HTMLOListElement, index: number) {
  const first = track.children[0] as HTMLElement;
  const card = track.children[index] as HTMLElement;
  track.scrollTo({ left: card.offsetLeft - first.offsetLeft });
}

export function LessonPreview() {
  const trackRef = useRef<HTMLOListElement>(null);
  const cancelPreview = useRef<(() => void) | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timers: number[] = [];
    let started = false;
    const stop = () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio < 0.5) {
          if (started) stop();
          return;
        }
        if (started) return;

        started = true;
        cards.slice(1).forEach((_, index) => {
          timers.push(window.setTimeout(() => scrollToCard(track, index + 1), 1400 * (index + 1)));
        });
      },
      { threshold: 0.5 },
    );
    cancelPreview.current = stop;
    observer.observe(track);
    return stop;
  }, []);

  function updateCards(event: UIEvent<HTMLOListElement>) {
    const track = event.currentTarget;
    const first = track.children[0] as HTMLElement;
    const second = track.children[1] as HTMLElement;
    const step = second.offsetLeft - first.offsetLeft;
    if (!step) return;
    const position = track.scrollLeft / step;

    setActive(Math.min(cards.length - 1, Math.max(0, Math.round(position))));
    Array.from(track.children).forEach((item, index) => {
      const card = item.firstElementChild as HTMLElement;
      const offset = Math.max(-1, Math.min(1, index - position));
      card.style.setProperty('--card-turn', `${offset * -28}deg`);
      card.style.setProperty('--card-scale', String(1 - Math.abs(offset) * 0.06));
    });
  }

  return (
    <div
      className="lesson-preview mt-6 rounded-card border border-line bg-canvas py-4 sm:py-7"
      onPointerDown={() => cancelPreview.current?.()}
      onFocusCapture={() => cancelPreview.current?.()}
      onWheel={() => cancelPreview.current?.()}
    >
      <ol
        ref={trackRef}
        className="lesson-preview-track"
        onScroll={updateCards}
        aria-label="Пример работы с уроком"
        tabIndex={0}
      >
        {cards.map(({ label, title, tone, body, detail }) => (
          <li key={label} className="lesson-preview-slide">
            <article
              className={`lesson-preview-card flex h-full flex-col rounded-card border border-line p-4 text-ink sm:p-6 ${tone}`}
            >
              <p className="text-xs font-semibold text-muted sm:text-sm">{label}</p>
              <h3 className="mt-2 font-display text-xl font-bold leading-tight tracking-tight sm:text-[1.65rem]">
                {title}
              </h3>
              <div className="mt-3 grow text-sm leading-relaxed sm:text-base">{body}</div>
              <p className="mt-4 border-t border-line pt-3 text-xs leading-snug text-muted sm:text-sm">
                {detail}
              </p>
            </article>
          </li>
        ))}
      </ol>
      <div
        role="group"
        aria-label="Шаги примера"
        className="mx-auto mt-3 grid max-w-[28rem] grid-cols-[0.75fr_1fr_1.35fr_1.1fr] gap-1 px-2 sm:mt-4 sm:grid-cols-4 sm:gap-2"
      >
        {cards.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            aria-current={index === active ? 'step' : undefined}
            className="rounded-full px-1 py-2 text-center font-semibold text-muted aria-[current=step]:bg-olive-soft aria-[current=step]:text-ink sm:px-4"
            onClick={() => {
              cancelPreview.current?.();
              if (trackRef.current) scrollToCard(trackRef.current, index);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
