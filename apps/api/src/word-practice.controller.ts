import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { auth } from './auth.js';
import { prisma } from './database.js';
import { checkWordAnswer, acceptedWordForms } from './word-answer.js';
import { mixedTasks, type TranslationOption } from './word-practice-tasks.js';

class StartWordPracticeDto {
  @ApiProperty({ enum: ['writing', 'material'] }) mode!: string;
  @ApiProperty({ description: 'Ключ повторной отправки, созданный клиентом' }) requestKey!: string;
  @ApiPropertyOptional() topic?: string;
  @ApiPropertyOptional() partOfSpeech?: string;
  @ApiPropertyOptional() materialId?: string;
  @ApiPropertyOptional({ description: 'До 5 слов или весь набор', enum: [5, 'all'] }) limit?:
    number | string;
  @ApiPropertyOptional() repeatSessionId?: string;
  @ApiPropertyOptional() mixed?: boolean;
}
class WordPracticeAnswerDto {
  @ApiPropertyOptional() answer?: string;
  @ApiPropertyOptional() optionId?: string;
  @ApiPropertyOptional() skip?: boolean;
}
class WordPracticeRatingDto {
  @ApiProperty({ enum: [1, 2, 3, 4] }) rating!: number;
}
const startSchema = z
  .object({
    mode: z.enum(['writing', 'material']),
    requestKey: z.string().min(10).max(80),
    topic: z.string().min(1).max(80).optional(),
    partOfSpeech: z.string().min(1).max(80).optional(),
    materialId: z.string().min(1).max(80).optional(),
    limit: z.union([z.literal(5), z.literal('all')]).default(5),
    repeatSessionId: z.string().min(1).max(80).optional(),
    mixed: z.boolean().default(false),
  })
  .strict();
const answerSchema = z
  .object({
    answer: z.string().max(160).optional(),
    optionId: z.string().min(1).max(80).optional(),
    skip: z.boolean().optional(),
  })
  .strict();
const include = {
  material: { select: { title: true } },
  items: { orderBy: { position: 'asc' as const }, include: { vocabItem: true } },
} satisfies Prisma.WordPracticeSessionInclude;
type Session = Prisma.WordPracticeSessionGetPayload<{ include: typeof include }>;
type Database = Prisma.TransactionClient;
const isDone = (item: Session['items'][number]) =>
  item.kind === 'card' ? item.cardRating !== null : item.answeredAt !== null;
const optionsOf = (item: Session['items'][number]): TranslationOption[] =>
  z.array(z.object({ id: z.string(), label: z.string() })).parse(item.choices ?? []);
function phaseOf(session: Session) {
  if (session.phase === 'complete' || !session.items.length) return 'complete';
  if (session.phase === 'cards' && session.items.every((item) => item.cardRating !== null))
    return 'bridge';
  if (session.phase === 'writing' && session.items.every((item) => item.answeredAt !== null))
    return 'complete';
  if (session.phase === 'mixed' && session.items.every(isDone)) return 'complete';
  return session.phase;
}
function isDifficult(item: Session['items'][number]) {
  return (item.cardRating !== null && item.cardRating <= 2) || item.correct === false;
}
function serialize(session: Session) {
  const phase = phaseOf(session);
  const mixed = session.items.some((item) => item.kind !== 'legacy');
  const current =
    phase === 'mixed'
      ? session.items.find((item) => !isDone(item))
      : phase === 'cards'
        ? session.items.find((item) => item.cardRating === null)
        : phase === 'writing'
          ? session.items.find((item) => !item.answeredAt)
          : undefined;
  return {
    id: session.id,
    mode: session.mode,
    phase,
    mixed,
    materialId: session.materialId,
    materialTitle: session.material?.title ?? null,
    updatedAt: session.updatedAt,
    total: session.items.length,
    done: session.items.filter(isDone).length,
    cardsDone: session.items.filter((item) => item.cardRating !== null).length,
    writingDone: session.items.filter((item) => item.kind !== 'choice' && item.answeredAt !== null)
      .length,
    writingCorrect: session.items.filter((item) => item.kind !== 'choice' && item.correct === true)
      .length,
    choiceDone: session.items.filter((item) => item.kind === 'choice' && item.answeredAt !== null)
      .length,
    choiceCorrect: session.items.filter((item) => item.kind === 'choice' && item.correct === true)
      .length,
    current: current
      ? {
          id: current.id,
          kind: phase === 'mixed' ? current.kind : phase === 'cards' ? 'card' : 'writing',
          ...(current.kind === 'choice'
            ? { options: optionsOf(current) }
            : { translation: current.vocabItem.translation }),
          partOfSpeech: current.vocabItem.partOfSpeech,
          multipleForms: acceptedWordForms(current.vocabItem.term).length > 1,
          ...(phase === 'cards' || current.kind === 'card' || current.kind === 'choice'
            ? { term: current.vocabItem.term }
            : {}),
          ...(phase === 'cards' || current.kind === 'card'
            ? { example: current.vocabItem.example }
            : {}),
        }
      : null,
    // Answers and examples are revealed only in the result, never in the writing prompt.
    results:
      phase === 'complete'
        ? session.items.map((item) => ({
            id: item.id,
            vocabItemId: item.vocabItemId,
            kind: item.kind,
            term: item.vocabItem.term,
            translation: item.vocabItem.translation,
            cardRating: item.cardRating,
            answer: item.answer,
            correct: item.correct,
            skipped: item.skipped,
            difficult: isDifficult(item),
          }))
        : [],
  };
}
async function owned(database: Pick<Database, 'wordPracticeSession'>, ownerId: string, id: string) {
  const session = await database.wordPracticeSession.findFirst({ where: { id, ownerId }, include });
  if (!session)
    throw new NotFoundException('Тренировка не найдена. Возможно, материал был удалён.');
  return session;
}
async function transaction<T>(run: (tx: Database) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(run, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        attempt < 3 &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002'].includes(error.code)
      )
        continue;
      throw error;
    }
  }
}

@Controller('word-practice')
@ApiTags('Практика слов')
@ApiCookieAuth('sessionCookie')
@ApiUnauthorizedResponse({ description: 'Сессия отсутствует или истекла' })
export class WordPracticeController {
  private async userId(request: Request) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw new UnauthorizedException();
    return session.user.id;
  }
  @Get('latest')
  @ApiOperation({ summary: 'Последнее занятие: продолжить или открыть результат' })
  async latest(@Req() request: Request) {
    const ownerId = await this.userId(request);
    const session = await prisma.wordPracticeSession.findFirst({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      include,
    });
    return session ? serialize(session) : null;
  }
  @Get('sessions/:id')
  @ApiOperation({ summary: 'Открыть собственное занятие' })
  async detail(@Req() request: Request, @Param('id') id: string) {
    return serialize(await owned(prisma, await this.userId(request), id));
  }

  @Post('sessions')
  @ApiOperation({ summary: 'Начать свободную тренировку по подтверждённым словам' })
  @ApiBody({ type: StartWordPracticeDto })
  async start(@Req() request: Request, @Body() body: unknown) {
    const ownerId = await this.userId(request);
    const parsed = startSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Выбери режим, набор и длину тренировки.');
    const input = parsed.data;
    return transaction(async (tx) => {
      const existing = await tx.wordPracticeSession.findUnique({
        where: { ownerId_requestKey: { ownerId, requestKey: input.requestKey } },
        include,
      });
      if (existing) return serialize(existing);
      let materialId = input.materialId;
      let ids: string[] | undefined;
      if (input.repeatSessionId) {
        const previous = await owned(tx, ownerId, input.repeatSessionId);
        if (phaseOf(previous) !== 'complete')
          throw new BadRequestException('Сначала заверши текущую тренировку.');
        ids = previous.items.filter(isDifficult).map((item) => item.vocabItemId);
        materialId = previous.materialId ?? undefined;
        if (!ids.length) throw new BadRequestException('В этом занятии нет слов для повтора.');
      }
      if (input.mode === 'material' && !materialId)
        throw new BadRequestException('Выбери материал.');
      if (
        materialId &&
        !(await tx.material.findFirst({
          where: { id: materialId, ownerId, status: 'READY' },
          select: { id: true },
        }))
      )
        throw new NotFoundException('Сохранённый материал не найден.');
      const items = await tx.vocabItem.findMany({
        where: {
          ownerId,
          ...(ids ? { id: { in: ids } } : {}),
          ...(input.topic && !ids ? { semanticTopic: input.topic } : {}),
          ...(input.partOfSpeech && !ids ? { partOfSpeech: input.partOfSpeech } : {}),
          ...(materialId ? { materials: { some: { materialId } } } : {}),
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: input.limit === 'all' ? 1001 : 5,
        select: { id: true, translation: true, partOfSpeech: true },
      });
      if (!items.length)
        throw new BadRequestException('В выбранном наборе пока нет сохранённых слов.');
      if (items.length > 1000)
        throw new BadRequestException(
          'В наборе больше 1000 слов. Выбери отдельную тему или материал.',
        );
      const session = await tx.wordPracticeSession.create({
        data: {
          ownerId,
          requestKey: input.requestKey,
          mode: input.mode,
          phase: input.mode === 'material' ? (input.mixed ? 'mixed' : 'cards') : 'writing',
          materialId,
          items: {
            create:
              input.mode === 'material' && input.mixed
                ? mixedTasks(items)
                : items.map((word, position) => ({ vocabItemId: word.id, position })),
          },
        },
        include,
      });
      return serialize(session);
    });
  }
  @Post('sessions/:id/cards/:itemId')
  @ApiBody({ type: WordPracticeRatingDto })
  @ApiOperation({ summary: 'Оценить карточку без изменения FSRS' })
  async rate(
    @Req() request: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    const ownerId = await this.userId(request);
    const parsed = z
      .object({ rating: z.number().int().min(1).max(4) })
      .strict()
      .safeParse(body);
    if (!parsed.success) throw new BadRequestException('Выбери оценку карточки.');
    return transaction(async (tx) => {
      const session = await owned(tx, ownerId, id);
      const item = session.items.find((item) => item.id === itemId);
      if (!item) throw new NotFoundException('Слово больше не доступно в занятии.');
      if (item.cardRating !== null) return serialize(session);
      const mixed = session.phase === 'mixed';
      if (
        mixed
          ? item.kind !== 'card' || session.items.find((i) => !isDone(i))?.id !== itemId
          : phaseOf(session) !== 'cards' ||
            session.items.find((i) => i.cardRating === null)?.id !== itemId
      )
        throw new ConflictException('Сначала оцени текущую карточку.');
      await tx.wordPracticeItem.update({
        where: { id: itemId },
        data: { cardRating: parsed.data.rating },
      });
      const next = phaseOf(await owned(tx, ownerId, id));
      await tx.wordPracticeSession.update({
        where: { id },
        data: {
          phase: next,
          completedAt: next === 'complete' ? new Date() : null,
          updatedAt: new Date(),
        },
      });
      return serialize(await owned(tx, ownerId, id));
    });
  }
  @Post('sessions/:id/answers/:itemId')
  @ApiBody({ type: WordPracticeAnswerDto })
  @ApiOperation({ summary: 'Проверить написание или выбранный перевод по собственному словарю' })
  async answer(
    @Req() request: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    const ownerId = await this.userId(request);
    const parsed = answerSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Проверь ответ и попробуй снова.');
    return transaction(async (tx) => {
      const session = await owned(tx, ownerId, id);
      const item = session.items.find((item) => item.id === itemId);
      if (!item) throw new NotFoundException('Слово больше не доступно в занятии.');
      const mixed = session.phase === 'mixed';
      if (
        item.kind === 'card' ||
        (!item.answeredAt &&
          (mixed
            ? session.items.find((i) => !isDone(i))?.id !== itemId
            : phaseOf(session) !== 'writing' ||
              session.items.find((i) => !i.answeredAt)?.id !== itemId))
      )
        throw new ConflictException('Сначала ответь на текущее задание.');
      let feedback: ReturnType<typeof checkWordAnswer>;
      if (item.kind === 'choice') {
        const options = optionsOf(item);
        const expected = options.find((option) => option.id === item.vocabItemId);
        if (!expected) throw new ConflictException('Задание недоступно. Выбери другой набор.');
        const skipped = item.answeredAt ? item.skipped : parsed.data.skip === true;
        const selected = item.answeredAt
          ? options.find((option) => option.label === item.answer)
          : options.find((option) => option.id === parsed.data.optionId);
        if (!skipped && !selected)
          throw new BadRequestException('Выбери один из предложенных переводов.');
        const correct = !skipped && selected?.id === item.vocabItemId;
        feedback = {
          correct,
          skipped,
          answer: skipped ? '' : selected!.label,
          expected: expected.label,
          term: item.vocabItem.term,
          message: correct
            ? 'Верно'
            : 'Посмотри перевод. Это слово останется в результате для повтора.',
          differences: [],
        };
      } else {
        if (!item.answeredAt && !parsed.data.skip && !parsed.data.answer?.trim())
          throw new BadRequestException('Напиши слово или выбери «Не помню».');
        const synonyms = await tx.vocabItem.findMany({
          where: {
            ownerId,
            normalizedMeaning: item.vocabItem.normalizedMeaning,
            ...(item.vocabItem.partOfSpeech
              ? { OR: [{ partOfSpeech: item.vocabItem.partOfSpeech }, { partOfSpeech: null }] }
              : {}),
          },
          select: { term: true },
        });
        feedback = checkWordAnswer(
          item.vocabItem.term,
          item.answeredAt ? (item.answer ?? '') : (parsed.data.answer ?? ''),
          item.answeredAt ? item.skipped : parsed.data.skip === true,
          synonyms.map((word) => word.term),
        );
      }
      if (!item.answeredAt) {
        await tx.wordPracticeItem.update({
          where: { id: itemId },
          data: {
            answer: feedback.answer,
            correct: feedback.correct,
            skipped: parsed.data.skip === true,
            answeredAt: new Date(),
          },
        });
        const next = phaseOf(await owned(tx, ownerId, id));
        await tx.wordPracticeSession.update({
          where: { id },
          data: {
            phase: next,
            completedAt: next === 'complete' ? new Date() : null,
            updatedAt: new Date(),
          },
        });
      } else feedback.correct = item.correct === true;
      return {
        session: serialize(await owned(tx, ownerId, id)),
        feedback: {
          ...feedback,
          kind: item.kind === 'choice' ? 'choice' : 'writing',
          example: item.vocabItem.example,
          translation: item.vocabItem.translation,
          partOfSpeech: item.vocabItem.partOfSpeech,
          multipleForms: acceptedWordForms(item.vocabItem.term).length > 1,
        },
      };
    });
  }
  @Post('sessions/:id/continue')
  @ApiOperation({ summary: 'Перейти от карточек к письменным заданиям' })
  async continueWriting(@Req() request: Request, @Param('id') id: string) {
    const ownerId = await this.userId(request);
    return transaction(async (tx) => {
      const session = await owned(tx, ownerId, id);
      if (phaseOf(session) === 'bridge')
        await tx.wordPracticeSession.update({ where: { id }, data: { phase: 'writing' } });
      else if (!['writing', 'complete'].includes(phaseOf(session)))
        throw new ConflictException('Сначала пройди карточки.');
      return serialize(await owned(tx, ownerId, id));
    });
  }
  @Post('sessions/:id/finish')
  @ApiOperation({ summary: 'Завершить занятие по желанию, сохранив результат' })
  async finish(@Req() request: Request, @Param('id') id: string) {
    const ownerId = await this.userId(request);
    return transaction(async (tx) => {
      const session = await owned(tx, ownerId, id);
      if (session.phase !== 'complete')
        await tx.wordPracticeSession.update({
          where: { id },
          data: { phase: 'complete', completedAt: new Date() },
        });
      return serialize(await owned(tx, ownerId, id));
    });
  }
}
