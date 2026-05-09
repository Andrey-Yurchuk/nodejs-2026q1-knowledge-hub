import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AppLoggerService } from './common/logging/app-logger.service';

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
    .addTag('ai-rag', 'RAG: semantic index, search, and chat over articles (Gemini + Qdrant)')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('doc', app, document);

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port);
}
bootstrap();
