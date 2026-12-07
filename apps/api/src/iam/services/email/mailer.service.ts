/**
 * Veyora Email Delivery (ADR-026)
 * Provider-independent port + adapters. The dev-sink adapter is explicitly
 * marked and PRODUCTION BOOT FAILS if it is selected — dev behavior can never
 * silently become production behavior. Raw tokens appear only in the local
 * dev sink, never in production logs.
 */

import { Injectable, Logger } from '@nestjs/common';
import { mkdirSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface EmailMessage {
  to: string;
  subject: string;
  textBody: string;
  /** Machine-readable template id, e.g. 'email_verification', 'password_reset'. */
  templateId: string;
  payload: Record<string, unknown>;
}

export interface EmailPort {
  readonly name: string;
  send(message: EmailMessage): Promise<void>;
}

/**
 * Development-only mail sink. Writes structured JSON to a local file and logs
 * a clearly-marked line. NEVER wires itself in production (guarded in
 * MailerService factory).
 */
export class DevSinkEmailAdapter implements EmailPort {
  readonly name = 'dev-sink';
  private readonly logger = new Logger('DevSinkEmail');
  private readonly sinkPath =
    process.env['DEV_MAIL_SINK_PATH'] || resolve(process.cwd(), '.dev-mail-sink.jsonl');

  async send(message: EmailMessage): Promise<void> {
    const entry = {
      timestamp: new Date().toISOString(),
      adapter: 'DEV-SINK (no real email was sent)',
      ...message,
    };
    try {
      mkdirSync(resolve(process.cwd()), { recursive: true });
      appendFileSync(this.sinkPath, `${JSON.stringify(entry)}\n`);
    } catch {
      throw new Error('Could not write to the local mail file.');
    }
    this.logger.warn(
      `DEV SINK — no real email sent. Subject="${message.subject}" To=${message.to}`,
    );
  }
}

/** SMTP adapter for real providers (selected by EMAIL_PROVIDER=smtp). */
export class SmtpEmailAdapter implements EmailPort {
  readonly name = 'smtp';
  private readonly logger = new Logger('SmtpEmail');

  private async transport() {
    const { default: nodemailer } = await import('nodemailer');
    const host = process.env['SMTP_HOST']?.trim();
    const secure = process.env['SMTP_SECURE'] === 'true';
    const port = Number(process.env['SMTP_PORT'] || (secure ? 465 : 587));
    const user = process.env['SMTP_USER']?.trim();
    const pass = process.env['SMTP_PASSWORD'];
    if (!host) {
      throw new Error('SMTP_HOST is required when EMAIL_PROVIDER=smtp.');
    }
    return nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      auth: user ? { user, pass } : undefined,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    try {
      const transporter = await this.transport();
      const result = await transporter.sendMail({
        from: process.env['MAIL_FROM'] || 'Veyora <no-reply@veyora.pk>',
        to: message.to,
        subject: message.subject,
        text: message.textBody,
      });
      if (!result.accepted.length)
        throw Object.assign(new Error('No accepted recipients.'), { code: 'EENVELOPE' });
    } catch (error) {
      this.logFailure(error);
      throw new Error('The SMTP relay did not accept the email.');
    }
    this.logger.log(`SMTP relay accepted template ${message.templateId}`);
  }

  /** Verifies relay access without creating or sending a message. */
  async verify(): Promise<void> {
    try {
      const transporter = await this.transport();
      await transporter.verify();
    } catch (error) {
      this.logFailure(error);
      throw new Error('SMTP relay verification failed.');
    }
  }

  private logFailure(error: unknown): void {
    const codes = [
      'EAUTH',
      'ECONNECTION',
      'ECONNREFUSED',
      'EDNS',
      'EENVELOPE',
      'EMESSAGE',
      'ESOCKET',
      'ETIMEDOUT',
      'ETLS',
    ];
    const code =
      error instanceof Error &&
      'code' in error &&
      typeof error.code === 'string' &&
      codes.includes(error.code)
        ? error.code
        : 'UNKNOWN';
    const response =
      error instanceof Error && 'responseCode' in error ? error.responseCode : undefined;
    const status =
      typeof response === 'number' &&
      Number.isInteger(response) &&
      response >= 400 &&
      response <= 599
        ? ` (${response})`
        : '';
    this.logger.warn(`SMTP relay failure ${code}${status}.`);
  }
}

@Injectable()
export class MailerService {
  private adapter: EmailPort | undefined;
  private readonly logger = new Logger(MailerService.name);

  /** Resolves the adapter once; fails fast in production with the dev sink. */
  getAdapter(): EmailPort {
    if (this.adapter) return this.adapter;

    const provider = process.env['EMAIL_PROVIDER'] || 'dev-sink';
    if (provider === 'dev-sink') {
      if (process.env['NODE_ENV'] === 'production') {
        throw new Error(
          'EMAIL_PROVIDER=dev-sink is not permitted in production. Configure a real provider (smtp) before launch.',
        );
      }
      this.logger.warn('Email delivery uses the DEV SINK adapter — no real emails will be sent.');
      this.adapter = new DevSinkEmailAdapter();
      return this.adapter;
    }
    if (provider === 'smtp') {
      this.adapter = new SmtpEmailAdapter();
      return this.adapter;
    }
    throw new Error(`Unsupported EMAIL_PROVIDER: ${provider}`);
  }

  async sendVerificationEmail(to: string, rawToken: string): Promise<void> {
    const baseUrl = (process.env['WEB_BASE_URL'] || 'http://localhost:3000').replace(/\/+$/, '');
    await this.getAdapter().send({
      to,
      subject: 'Verify your Veyora email address',
      templateId: 'email_verification',
      textBody: [
        'Welcome to Veyora!',
        '',
        'Confirm your email address to activate all account features:',
        `${baseUrl}/verify-email?token=${rawToken}`,
        '',
        'This link expires in 24 hours. If you did not create an account, you can ignore this email.',
      ].join('\n'),
      payload: { verificationToken: rawToken, baseUrl },
    });
  }

  async sendPasswordResetEmail(to: string, rawToken: string): Promise<void> {
    const baseUrl = (process.env['WEB_BASE_URL'] || 'http://localhost:3000').replace(/\/+$/, '');
    await this.getAdapter().send({
      to,
      subject: 'Reset your Veyora password',
      templateId: 'password_reset',
      textBody: [
        'A password reset was requested for your Veyora account.',
        '',
        `Reset link (valid for 30 minutes): ${baseUrl}/reset-password?token=${rawToken}`,
        '',
        'If you did not request this, no action is needed — your password is unchanged.',
      ].join('\n'),
      payload: { resetToken: rawToken, baseUrl },
    });
  }

  async sendStaffInvitationEmail(to: string, rawToken: string): Promise<void> {
    const url = new URL(
      '/staff/accept-invitation',
      process.env['WEB_BASE_URL'] ?? 'http://localhost:3000',
    );
    url.hash = new URLSearchParams({ token: rawToken }).toString();
    await this.getAdapter().send({
      to,
      subject: 'Veyora staff invitation',
      templateId: 'staff_invitation',
      textBody: 'Accept your Veyora staff invitation at ' + url.toString(),
      payload: { url: url.toString() },
    });
  }
}
