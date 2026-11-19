import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { MaterialsController } from './materials.controller.js';
import { WordPracticeController } from './word-practice.controller.js';
import { StudyController } from './study.controller.js';
import { GrammarController } from './grammar.controller.js';
import { MaterialQueueService } from './material-queue.js';
import { TelegramService } from './telegram.service.js';
import { TelegramController } from './telegram.controller.js';

@Module({
  controllers: [
    AppController,
    MaterialsController,
    StudyController,
    WordPracticeController,
    GrammarController,
    TelegramController,
  ],
  providers: [MaterialQueueService, TelegramService],
})
export class AppModule {}
