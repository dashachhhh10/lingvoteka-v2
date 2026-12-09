import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { Link } from 'react-router-dom';
import { ThemeSwitch } from './theme';
import { PageVine } from './PageVine';
import { LessonPreview } from './LessonPreview';
import { TiltedGridHero, type TiltedGridCard } from './components/ui/tilted-grid-hero';
import { ActionLink } from './components/ui/button';

const telegramBotUrl = 'https://t.me/LingvotekaApp';

const sampleWords: TiltedGridCard[] = [
  {
    word: 'il limone',
    translation: 'лимон',
    category: 'Еда и напитки',
    example: 'Un limone sul tavolo.',
  },
  {
    word: 'ricordare',
    translation: 'помнить',
    category: 'Глаголы',
    example: 'Ricordo ogni parola.',
  },
  {
    word: 'la strada',
    translation: 'улица',
    category: 'Город',
    example: 'La strada è tranquilla.',
  },
  { word: 'insieme', translation: 'вместе', category: 'Общение', example: 'Studiamo insieme.' },
  { word: 'domani', translation: 'завтра', category: 'Время', example: 'Ci vediamo domani.' },
  {
    word: 'la storia',
    translation: 'история',
    category: 'Слова из урока',
    example: 'Racconto una storia.',
  },
];

const steps = [
  {
    number: '01',
    title: 'Добавь материал',
    text: 'Загрузи PDF, презентацию, документ или скриншот. Заметки с урока можно просто вставить текстом.',
  },
  {
    number: '02',
    title: 'Проверь разбор',
    text: 'Сверь предложенные слова и темы с фрагментами урока. Исправь перевод или убери лишнее перед сохранением.',
  },
  {
    number: '03',
    title: 'Закрепи слова',
    text: 'Возвращайся к словам в словаре, повторяй их по карточкам или пиши перевод с русского на итальянский.',
  },
  {
    number: '04',
    title: 'Потренируй грамматику',
    text: 'Открой объяснение темы на примерах из урока или сразу начни упражнения с проверкой ответов.',
  },
];

export function LandingPage() {
  const pageRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const scrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const { hash, pathname, search } = window.location;
    if (hash === '#demo') {
      window.history.replaceState(window.history.state, '', pathname + search);
    }
    const section = document.getElementById(window.location.hash.slice(1));
    if (section && pageRef.current?.contains(section)) {
      section.scrollIntoView({ behavior: 'instant' });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    return () => {
      window.history.scrollRestoration = scrollRestoration;
    };
  }, []);

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const context = gsap.context(() => {
      gsap.from('[data-landing-reveal]', {
        y: 18,
        autoAlpha: 0,
        duration: 0.75,
        ease: 'power3.out',
        stagger: 0.09,
        clearProps: 'all',
      });
    }, pageRef);
    return () => context.revert();
  }, []);

  return (
    <div ref={pageRef} className="min-h-dvh bg-canvas text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex min-h-[78px] max-w-[1360px] items-center justify-between gap-5 px-page">
          <Link to="/" className="wordmark" aria-label="Lingvoteka, главная">
            Lingvoteka<span className="wordmark-dot">.</span>
          </Link>
          <nav
            aria-label="Навигация лендинга"
            className="hidden items-center gap-7 text-sm font-semibold text-muted sm:flex"
          >
            <a className="transition-colors hover:text-ink" href="#how-it-works">
              Как это работает
            </a>
            <a className="transition-colors hover:text-ink" href="#telegram">
              Telegram
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <ThemeSwitch />
            <ActionLink to="/login">Войти</ActionLink>
          </div>
        </div>
      </header>

      <main>
        <section aria-labelledby="landing-title">
          <div className="mx-auto max-w-[960px] px-page pb-5 pt-9 text-center sm:pb-7 sm:pt-14">
            <h1
              id="landing-title"
              data-landing-reveal
              className="font-display text-[clamp(2.35rem,5.5vw,5rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-balance"
            >
              Урок закончился.
              <br />
              <span className="text-olive">Итальянский остался.</span>
            </h1>
            <p
              data-landing-reveal
              className="mx-auto mt-5 max-w-[54ch] text-base leading-relaxed text-muted sm:text-lg"
            >
              Загрузи конспект, фото или PDF. Lingvoteka найдёт слова с переводом и грамматические
              темы. Проверь разбор, затем повторяй слова и тренируй грамматику.
            </p>
            <div data-landing-reveal className="mt-6">
              <ActionLink to="/register">Создать аккаунт</ActionLink>
            </div>
          </div>
          <TiltedGridHero
            cards={sampleWords}
            speed={5}
            curve={65}
            tileHeight={60}
            axis={50}
            fade={10}
            className="h-[190px] w-full sm:h-[240px]"
          />
          <PageVine className="!mb-0" />
        </section>

        <section aria-labelledby="landing-demo-title" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-[1120px] px-page py-12 sm:py-18">
            <h2
              id="landing-demo-title"
              className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight tracking-[-0.03em] text-balance"
            >
              От конспекта к занятиям
            </h2>
            <LessonPreview />
          </div>
        </section>

        <section id="telegram" aria-labelledby="landing-telegram-title">
          <div className="mx-auto grid max-w-[1360px] gap-8 px-page py-12 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-12 sm:py-16">
            <div>
              <h2
                id="landing-telegram-title"
                className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight tracking-[-0.03em] text-balance"
              >
                Lingvoteka в Telegram
              </h2>
              <p className="mt-3 max-w-[50ch] leading-7 text-muted">
                Пришли боту фразу на итальянском, фото или файл с урока, и он подготовит разбор.
              </p>
              <ActionLink to={telegramBotUrl} reloadDocument className="mt-5">
                Открыть в Telegram
              </ActionLink>
            </div>
            <figure className="hidden text-center sm:block">
              <img
                src="/telegram-bot-qr.png"
                alt="QR-код бота @LingvotekaApp"
                width="132"
                height="132"
                loading="lazy"
                className="mx-auto size-[132px] rounded-xl"
              />
              <figcaption className="mt-2 text-sm text-muted">Наведи камеру телефона</figcaption>
            </figure>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-[1360px] px-page py-20 sm:py-28">
            <div className="grid gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-16">
              <h2 className="max-w-[11ch] font-display text-[clamp(2.25rem,4.5vw,4.25rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-balance">
                Как проходят занятия
              </h2>
              <div className="border-t border-line">
                {steps.map((step) => (
                  <div
                    key={step.number}
                    className="grid gap-3 border-b border-line py-7 sm:grid-cols-[50px_minmax(0,0.7fr)_minmax(0,1.3fr)] sm:gap-6"
                  >
                    <span className="text-sm font-semibold text-lemon">{step.number}</span>
                    <h3 className="font-display text-xl font-semibold tracking-tight">
                      {step.title}
                    </h3>
                    <p className="max-w-[52ch] text-sm leading-7 text-muted">{step.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1360px] px-page py-20 sm:py-28">
          <div className="grid gap-10 rounded-card bg-olive-soft p-8 sm:p-12 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div>
              <h2 className="max-w-[16ch] font-display text-[clamp(2rem,4vw,3.75rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-balance">
                Начни со своего урока
              </h2>
              <p className="mt-5 max-w-[55ch] leading-7 text-muted">
                Добавь любой материал на итальянском. Объяснения будут на русском, а примеры и
                задания — на итальянском.
              </p>
            </div>
            <ActionLink to="/register">Создать аккаунт</ActionLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-page py-7 text-sm text-muted">
        <div className="mx-auto max-w-[1360px]">Lingvoteka · итальянский из твоих уроков</div>
      </footer>
    </div>
  );
}
