import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { AppLoggerService } from './common/logging/app-logger.service';
import { ArticleModule } from './article/article.module';
import { AuthModule } from './auth/auth.module';
import { CategoryModule } from './category/category.module';
import { AiModule } from './ai/ai.module';
import { CommentModule } from './comment/comment.module';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { RagModule } from './rag/rag.module';
import { UserModule } from './user/user.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    AuthModule,
    CategoryModule,
    UserModule,
    ArticleModule,
    CommentModule,
    AiModule,
    RagModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    AppLoggerService,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
