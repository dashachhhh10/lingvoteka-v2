import 'dotenv/config';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import type { Request } from 'express';
const database = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname))
  throw new Error('Local database only');
const schema = `words_${randomUUID().replaceAll('-', '')}`;
database.searchParams.set('schema', schema);
process.env.DATABASE_URL = database.toString();
const { prisma } = await import('../src/database.js');
try {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: process.env,
    stdio: 'pipe',
  });
  const { auth } = await import('../src/auth.js');
  const { WordPracticeController } = await import('../src/word-practice.controller.js');
  const { StudyController } = await import('../src/study.controller.js');
  const practice = new WordPracticeController(),
    study = new StudyController();
  async function register() {
    const r = await auth.handler(
      new globalThis.Request(`${process.env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: process.env.WEB_ORIGIN! },
        body: JSON.stringify({
          name: 'Synthetic word practice',
          email: `${randomUUID()}@example.invalid`,
          password: `Synthetic-${randomUUID()}`,
        }),
      }),
    );
    assert.equal(r.status, 200);
    const { user } = (await r.json()) as { user: { id: string } };
    return {
      id: user.id,
      request: {
        headers: {
          cookie: r.headers
            .getSetCookie()
            .map((v) => v.split(';')[0])
            .join('; '),
        },
      } as Request,
    };
  }
  const owner = await register(),
    other = await register();
  const material = await prisma.material.create({
    data: { ownerId: owner.id, title: 'Synthetic market', status: 'READY' },
  });
  const foreignMaterial = await prisma.material.create({
    data: { ownerId: other.id, title: 'Private synthetic material', status: 'READY' },
  });
  const words = [];
  for (const [term, translation] of [
    ['il limone', 'лимон'],
    ['il caffè', 'кофе'],
    ['l’uovo / le uova', 'яйцо / яйца'],
  ]) {
    const word = await study.addVocabulary(owner.request, { term, translation });
    words.push(word);
    await prisma.vocabItem.update({
      where: { id: word.id },
      data: {
        partOfSpeech: 'Существительное',
        semanticTopic: 'Еда и напитки',
        categoryStatus: 'READY',
        materials: { create: { materialId: material.id } },
      },
    });
  }
  const scheduled = await study.queue(owner.request);
  await study.review(owner.request, scheduled.cards[0]!.id, { rating: 2 });
  const beforeStates = await prisma.reviewState.findMany({
    where: { userId: owner.id },
    include: { events: true },
  });
  const beforeDeferred = await prisma.deferredCard.findMany({ where: { userId: owner.id } });
  await assert.rejects(practice.latest({ headers: {} } as Request));
  await assert.rejects(
    practice.start(owner.request, {
      mode: 'material',
      requestKey: randomUUID(),
      materialId: foreignMaterial.id,
    }),
  );
  await assert.rejects(
    practice.start(owner.request, { mode: 'writing', requestKey: randomUUID(), ownerId: other.id }),
  );
  const key = randomUUID(),
    payload = { mode: 'material', materialId: material.id, limit: 'all', requestKey: key };
  const [session, duplicate] = await Promise.all([
    practice.start(owner.request, payload),
    practice.start(owner.request, payload),
  ]);
  assert.equal(session.id, duplicate.id);
  assert.equal(session.total, 3);
  assert.equal(session.phase, 'cards');
  await assert.rejects(practice.detail(other.request, session.id));
  await assert.rejects(practice.finish(other.request, session.id));
  await assert.rejects(practice.continueWriting(owner.request, session.id));
  const first = session.current!;
  const rated = await practice.rate(owner.request, session.id, first.id, { rating: 2 });
  const ratedTwice = await practice.rate(owner.request, session.id, first.id, { rating: 1 });
  assert.equal(rated.cardsDone, 1);
  assert.equal(ratedTwice.cardsDone, 1);
  const second = rated.current!;
  await practice.rate(owner.request, session.id, second.id, { rating: 1 });
  const third = (await practice.detail(owner.request, session.id)).current!;
  await practice.rate(owner.request, session.id, third.id, { rating: 3 });
  const bridge = await practice.detail(owner.request, session.id);
  assert.equal(bridge.phase, 'bridge');
  assert.equal(bridge.total, 3);
  const writing = await practice.continueWriting(owner.request, session.id);
  assert.equal(writing.phase, 'writing');
  assert.equal('term' in writing.current!, false);
  assert.equal('example' in writing.current!, false);
  assert.deepEqual(writing.results, []);
  const one = writing.current!;
  const [a, b] = await Promise.all([
    practice.answer(owner.request, session.id, one.id, {
      answer: first.term!.toLocaleUpperCase('it'),
    }),
    practice.answer(owner.request, session.id, one.id, {
      answer: first.term!.toLocaleUpperCase('it'),
    }),
  ]);
  assert.equal(a.session.writingDone, 1);
  assert.equal(b.session.writingDone, 1);
  assert.equal(a.feedback.correct, true);
  await assert.rejects(practice.answer(other.request, session.id, one.id, { answer: 'anything' }));
  const two = a.session.current!;
  const wrong = await practice.answer(owner.request, session.id, two.id, { answer: 'il caffe' });
  assert.equal(wrong.feedback.correct, false);
  assert.match(wrong.feedback.message, /ударение/);
  assert.equal(wrong.feedback.translation, 'кофе');
  const three = wrong.session.current!;
  const end = await practice.answer(owner.request, session.id, three.id, { answer: 'le uova' });
  assert.equal(end.feedback.correct, true);
  assert.equal(end.session.phase, 'complete');
  assert.equal(end.session.writingDone, 3);
  assert.equal(end.session.writingCorrect, 2);
  assert.equal(end.session.results.filter((item) => item.difficult).length, 2);
  const replay = await practice.answer(owner.request, session.id, two.id, { answer: 'il caffè' });
  assert.equal(replay.feedback.correct, false);
  assert.equal(replay.feedback.answer, 'il caffe');
  assert.equal(replay.session.writingCorrect, 2);
  const latest = await practice.latest(owner.request);
  assert.equal(latest!.id, session.id);
  const repeat = await practice.start(owner.request, {
    mode: 'writing',
    repeatSessionId: session.id,
    limit: 'all',
    requestKey: randomUUID(),
  });
  assert.equal(repeat.total, 2);
  assert.equal(repeat.phase, 'writing');
  assert.equal(repeat.results.length, 0);
  const activeReload = await practice.detail(owner.request, repeat.id);
  assert.equal(activeReload.current!.id, repeat.current!.id);
  const skipped = await practice.answer(owner.request, repeat.id, repeat.current!.id, {
    skip: true,
  });
  assert.equal(skipped.feedback.correct, false);
  const finished = await practice.finish(owner.request, repeat.id);
  assert.equal(finished.phase, 'complete');
  assert.equal(finished.writingDone, 1);
  assert.deepEqual(
    await prisma.reviewState.findMany({ where: { userId: owner.id }, include: { events: true } }),
    beforeStates,
  );
  assert.deepEqual(
    await prisma.deferredCard.findMany({ where: { userId: owner.id } }),
    beforeDeferred,
  );
  const globalSession = await practice.start(owner.request, {
    mode: 'writing',
    limit: 'all',
    requestKey: randomUUID(),
  });
  const itemIds = await prisma.wordPracticeItem.findMany({
    where: { sessionId: globalSession.id },
  });
  await prisma.vocabItem.delete({ where: { id: words[0]!.id } });
  assert.equal((await practice.detail(owner.request, globalSession.id)).total, 2);
  assert.equal(
    await prisma.wordPracticeItem.count({
      where: { id: { in: itemIds.filter((i) => i.vocabItemId === words[0]!.id).map((i) => i.id) } },
    }),
    0,
  );
  await prisma.material.delete({ where: { id: material.id } });
  await assert.rejects(practice.detail(owner.request, session.id));
  await assert.rejects(practice.detail(owner.request, repeat.id));
  // A standalone session follows still-saved words, not an unrelated source's lifecycle.
  assert.equal((await practice.detail(owner.request, globalSession.id)).total, 2);
  const foreign = await study.addVocabulary(other.request, {
    term: 'privato',
    translation: 'личный',
  });
  assert.equal(await practice.latest(other.request), null);
  const onlyOwn = await practice.start(owner.request, {
    mode: 'writing',
    limit: 'all',
    requestKey: randomUUID(),
  });
  assert.equal(onlyOwn.total, 2);
  assert.equal(
    await prisma.wordPracticeItem.count({
      where: { sessionId: onlyOwn.id, vocabItemId: foreign.id },
    }),
    0,
  );
  console.log(
    'word_practice=PASS owner_isolation=PASS concurrent_start_and_answer=PASS no_answer_leak=PASS finite_queue=PASS persisted_results_and_repeat=PASS unchanged_fsrs=PASS cascading_deletion=PASS',
  );
} finally {
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await prisma.$disconnect();
}
