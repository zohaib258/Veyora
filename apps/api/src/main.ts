/**
 * Veyora Modular Monolith API - Bootstrap
 * Structured logging, API versioning, global validation, Swagger (non-prod).
 * Pipeline configuration lives in app.setup.ts (shared with integration tests).
 */

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { StructuredLogger } from './common/logging/structured-logger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    // Nest's default logger prints human-readable lines; our JSON logger is
    // attached below for every application-level log call.
    bufferLogs: true,
  });

  const logger = new StructuredLogger();
  app.useLogger(logger);

  configureApp(app);

  if (process.env['NODE_ENV'] !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Veyora Modular Monolith API')
      .setDescription(
        'Veyora Global Fashion E-Commerce Platform backend. Standard response envelope per @veyora/contracts.',
      )
      .setVersion('1.0')
      .addTag('health', 'Application & infrastructure health')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
    logger.log('Swagger UI available at /api/docs', 'Bootstrap');
  }

  const port = Number(process.env['PORT'] || 4000);
  if (process.env['VEYORA_LOCAL_SMTP'] === '1' && process.env['NODE_ENV'] !== 'production') {
    await app.listen(port, 'localhost');
  } else {
    await app.listen(port);
  }
  logger.log(`Veyora Modular Monolith API running on port ${port}`, 'Bootstrap');
}

bootstrap().catch((err) => {
  new StructuredLogger().error(`Fatal bootstrap error: ${err instanceof Error ? err.stack : err}`);
  process.exit(1);
});
