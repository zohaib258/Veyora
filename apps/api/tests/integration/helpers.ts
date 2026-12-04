/**
 * Veyora Integration Test Helpers
 * Boots the real AppModule (same middleware, guards, pipes and filters as the
 * HTTP bootstrap) against the disposable database.
 */

import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { PrismaService } from '../../src/database/prisma.service';
import { RedisService } from '../../src/redis/redis.service';
import { PasswordService } from '../../src/iam/services/password.service';

export const TEST_PASSWORD = 'IntegrationTest123';

export interface CreateUserOptions {
  email?: string;
  password?: string;
  roles?: string[];
  isEmailVerified?: boolean;
  isActive?: boolean;
}

export interface TestUser {
  id: string;
  email: string;
  password: string;
}

export async function createTestApp(): Promise<INestApplication> {
  // Surface unexpected 500s in test output while keeping request logs quiet.
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  await app.init();

  // Isolate Redis rate-limit counters for this app instance.
  const redis = app.get(RedisService);
  redis.getClient().options.keyPrefix = 'veyora-test:' + randomUUID() + ':';

  return app;
}

export async function createTestUser(
  app: INestApplication,
  options: CreateUserOptions = {},
): Promise<TestUser> {
  const prisma = app.get(PrismaService);
  const passwords = app.get(PasswordService);

  const email = options.email ?? `user-${randomUUID()}@veyora.test`;
  const password = options.password ?? TEST_PASSWORD;
  const roles = options.roles ?? ['CUSTOMER'];

  await prisma.user.create({
    data: {
      email,
      passwordHash: await passwords.hash(password),
      firstName: 'Integration',
      lastName: 'Tester',
      isEmailVerified: options.isEmailVerified ?? true,
      isActive: options.isActive ?? true,
      roles: { create: roles.map((roleId) => ({ roleId })) },
    },
  });

  const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  return { id: user.id, email, password };
}

/** Returns the newest captured dev-sink message for a recipient/template. */
export function readLatestEmail(
  to: string,
  templateId: 'email_verification' | 'password_reset',
): { payload: Record<string, string>; subject: string } {
  const path = process.env['DEV_MAIL_SINK_PATH'];
  if (!path) {
    throw new Error('DEV_MAIL_SINK_PATH is not configured for tests.');
  }
  const lines = readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(
      (line) =>
        JSON.parse(line) as {
          to: string;
          templateId: string;
          payload: Record<string, string>;
          subject: string;
        },
    )
    .filter((entry) => entry.to === to && entry.templateId === templateId);
  const latest = lines.at(-1);
  if (!latest) {
    throw new Error(`No ${templateId} email captured for ${to}.`);
  }
  return latest;
}
