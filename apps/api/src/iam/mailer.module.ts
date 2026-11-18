/**
 * Veyora Mailer Module (ADR-026)
 */

import { Module } from '@nestjs/common';
import { MailerService } from './services/email/mailer.service';

@Module({
  providers: [MailerService],
  exports: [MailerService],
})
export class MailerModule {}
