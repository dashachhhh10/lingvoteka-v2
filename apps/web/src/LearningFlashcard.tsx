import { useEffect, useRef, useState, type PointerEvent, type TouchEvent } from 'react';
import { Button } from './components/ui/button';

type Drag = { id: number; x: number; y: number; time: number; moved: boolean };
/** Independent free-practice card. Its key is the item ID so the next answer is never mounted. */
export function LearningFlashcard({
  term,
  translation,
  example,
  pending,
  onRate,
}: {
  term: string;
  translation: string;
  example?: string | null;
  pending: boolean;
  onRate: (rating: number) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const motion = useRef<HTMLDivElement>(null);
  const pointer = useRef<Drag | null>(null),
    touch = useRef<Drag | null>(null);
  const ignoreClick = useRef(0);
  const reset = () => {
    if (motion.current) motion.current.style.transform = '';
  };
  const move = (drag: Drag, x: number, y: number, factor: number) => {
    const dx = x - drag.x,
      dy = y - drag.y;
    if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy) * factor) return;
    drag.moved = true;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && motion.current)
      motion.current.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
  };
  const finish = (drag: Drag, x: number, y: number, isTouch: boolean) => {
    const dx = x - drag.x,
      dy = y - drag.y;
    if (!drag.moved && Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
    ignoreClick.current = performance.now() + 700;
    const quick =
      performance.now() - drag.time < (isTouch ? 450 : 320) && Math.abs(dx) >= (isTouch ? 18 : 24);
    reset();
    if (
      Math.abs(dx) > Math.abs(dy) * (isTouch ? 0.85 : 1.15) &&
      (Math.abs(dx) >= (isTouch ? 28 : 40) || quick)
    )
      onRate(dx > 0 ? 3 : 1);
  };
  function pointerStart(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'touch' || pending || event.button !== 0) return;
    pointer.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerEnd(event: PointerEvent<HTMLButtonElement>) {
    const drag = pointer.current;
    pointer.current = null;
    if (drag && drag.id === event.pointerId) finish(drag, event.clientX, event.clientY, false);
  }
  function touchStart(event: TouchEvent<HTMLButtonElement>) {
    if (pending || event.touches.length !== 1) return;
    const value = event.touches[0]!;
    touch.current = {
      id: value.identifier,
      x: value.clientX,
      y: value.clientY,
      time: performance.now(),
      moved: false,
    };
  }
  function touchEnd(event: TouchEvent<HTMLButtonElement>) {
    const drag = touch.current;
    touch.current = null;
    const value = Array.from(event.changedTouches).find((value) => value.identifier === drag?.id);
    if (drag && value) finish(drag, value.clientX, value.clientY, true);
  }
  useEffect(() => {
    if (pending) {
      pointer.current = null;
      touch.current = null;
      reset();
    }
  }, [pending]);
  return (
    <>
      <div className="flashcard-motion" ref={motion}>
        <button
          type="button"
          className="flashcard-button"
          disabled={pending}
          aria-pressed={revealed}
          aria-label={
            revealed
              ? `Перевод: ${translation}. Нажми, чтобы вернуться к слову.`
              : `Слово: ${term}. Нажми, чтобы увидеть перевод.`
          }
          onClick={() => {
            if (!pending && performance.now() >= ignoreClick.current)
              setRevealed((value) => !value);
          }}
          onPointerDown={pointerStart}
          onPointerMove={(e) => {
            if (pointer.current && !pending) move(pointer.current, e.clientX, e.clientY, 1.15);
          }}
          onPointerUp={pointerEnd}
          onPointerCancel={() => {
            pointer.current = null;
            reset();
          }}
          onTouchStart={touchStart}
          onTouchMove={(e) => {
            const drag = touch.current;
            const value = Array.from(e.touches).find((t) => t.identifier === drag?.id);
            if (drag && value && !pending) move(drag, value.clientX, value.clientY, 0.85);
          }}
          onTouchEnd={touchEnd}
          onTouchCancel={() => {
            touch.current = null;
            reset();
          }}
        >
          <span
            className={`flashcard-inner h-[clamp(220px,30svh,300px)]! ${revealed ? 'flipped' : ''}`}
          >
            <span className="flashcard-face flashcard-front" aria-hidden={revealed}>
              <span className="flashcard-kicker">Вспомни перевод</span>
              <strong lang="it">{term}</strong>
              <span className="flashcard-tap">Нажми, чтобы перевернуть</span>
            </span>
            <span className="flashcard-face flashcard-back" aria-hidden={!revealed}>
              <span className="flashcard-kicker">Перевод</span>
              <strong>{revealed ? translation : ''}</strong>
              {revealed && example && (
                <span className="flashcard-example" lang="it">
                  {example}
                </span>
              )}
            </span>
          </span>
        </button>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Button className="!px-3" variant="secondary" disabled={pending} onClick={() => onRate(1)}>
          Не знаю
        </Button>
        <Button className="!px-3" variant="secondary" disabled={pending} onClick={() => onRate(2)}>
          Трудно
        </Button>
        <Button className="!px-3" disabled={pending} onClick={() => onRate(3)}>
          Помню
        </Button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        Вправо — помню, влево — не знаю. Можно с любой стороны.
      </p>
    </>
  );
}
