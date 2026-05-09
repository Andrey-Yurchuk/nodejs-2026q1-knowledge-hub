import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AppLoggerService } from './common/logging/app-logger.service';

type SwaggerTag = { name: string; description?: string };

/** Puts `ai-rag` immediately after `ai` and drops the long RAG tag blurb from the spec. */
function orderAiRagBelowAi(document: { tags?: SwaggerTag[] }): void {
  const tags = document.tags;
  if (!tags?.length || !tags.some((t) => t.name === 'ai-rag')) {
    return;
  }
  const byName = new Map(tags.map((t) => [t.name, t]));
  const orderedNames = tags.map((t) => t.name).filter((n) => n !== 'ai-rag');
  const aiIdx = orderedNames.indexOf('ai');
  const namesWithAiRag =
    aiIdx >= 0
      ? [...orderedNames.slice(0, aiIdx + 1), 'ai-rag', ...orderedNames.slice(aiIdx + 1)]
      : [...orderedNames, 'ai-rag'];

  document.tags = namesWithAiRag.map((name) => {
    if (name === 'ai-rag') {
      return { name: 'ai-rag' };
    }
    const existing = byName.get(name)!;
    return existing.description !== undefined
      ? { name: existing.name, description: existing.description }
      : { name: existing.name };
  });
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const nestLogger = app.get(AppLoggerService);
  app.useLogger(nestLogger);
  app.flushLogs();

  app.set('trust proxy', 1);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const shutdown = async (reason: unknown, source: string) => {
    const stack =
      reason instanceof Error
        ? (reason.stack ?? reason.message)
        : String(reason);
    nestLogger.error(`${source}: ${stack}`, stack, 'Process');
    try {
      await app.close();
    } catch (e) {
      nestLogger.error(
        'Shutdown failed',
        e instanceof Error ? e.stack : String(e),
        'Process',
      );
    }
    process.exit(1);
  };

  process.on('uncaughtException', (err) => {
    void shutdown(err, 'uncaughtException');
  });
  process.on('unhandledRejection', (reason) => {
    void shutdown(reason, 'unhandledRejection');
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Knowledge Hub API')
    .setDescription('REST API for Knowledge Hub')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'JWT from POST /auth/login: paste accessToken only (Swagger adds the Bearer prefix).',
      },
      'JWT',
    )
    .addSecurityRequirements('JWT')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  orderAiRagBelowAi(document);
  SwaggerModule.setup('doc', app, document);

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port);
}
bootstrap();
