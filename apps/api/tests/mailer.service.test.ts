import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MailerService, SmtpEmailAdapter } from '../src/iam/services/email/mailer.service';

const relay = vi.hoisted(() => ({
  sendMail: vi.fn(),
  verify: vi.fn(),
  create: vi.fn(),
}));

vi.mock('nodemailer', () => ({ default: { createTransport: relay.create } }));

beforeEach(() => {
  vi.stubEnv('EMAIL_PROVIDER', 'smtp');
  vi.stubEnv('SMTP_HOST', 'relay.example.test');
  vi.stubEnv('SMTP_PORT', '465');
  vi.stubEnv('SMTP_SECURE', 'true');
  vi.stubEnv('SMTP_USER', 'fixture-user');
  vi.stubEnv('SMTP_PASSWORD', 'fixture-password');
  vi.stubEnv('MAIL_FROM', 'Veyora <accounts@example.test>');
  vi.stubEnv('WEB_BASE_URL', 'https://shop.example.test');
  relay.create.mockReturnValue({ sendMail: relay.sendMail, verify: relay.verify });
  relay.sendMail.mockResolvedValue({ accepted: ['test@example.test'] });
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('sends all three account emails through the configured relay with storefront links', async () => {
  const mailer = new MailerService();
  const recipient = 'test@example.test';

  await mailer.sendVerificationEmail(recipient, 'verification-fixture');
  await mailer.sendPasswordResetEmail(recipient, 'reset-fixture');
  await mailer.sendStaffInvitationEmail(recipient, 'invitation-fixture');

  expect(relay.create).toHaveBeenCalledWith(
    expect.objectContaining({
      host: 'relay.example.test',
      port: 465,
      secure: true,
      auth: { user: 'fixture-user', pass: 'fixture-password' },
    }),
  );
  expect(relay.sendMail).toHaveBeenCalledTimes(3);
  const expectedLinks = [
    'https://shop.example.test/verify-email?token=verification-fixture',
    'https://shop.example.test/reset-password?token=reset-fixture',
    'https://shop.example.test/staff/accept-invitation#token=invitation-fixture',
  ];
  expectedLinks.forEach((url, index) => {
    expect(relay.sendMail).toHaveBeenNthCalledWith(
      index + 1,
      expect.objectContaining({
        from: 'Veyora <accounts@example.test>',
        to: recipient,
        text: expect.stringContaining(url),
      }),
    );
  });
});

it('checks a STARTTLS relay without sending email', async () => {
  vi.stubEnv('SMTP_PORT', '587');
  vi.stubEnv('SMTP_SECURE', 'false');
  await new SmtpEmailAdapter().verify();
  expect(relay.create).toHaveBeenCalledWith(
    expect.objectContaining({ port: 587, secure: false, requireTLS: true }),
  );
  expect(relay.verify).toHaveBeenCalledOnce();
  expect(relay.sendMail).not.toHaveBeenCalled();
});

it('logs only the sanitized SMTP failure classification and response number', async () => {
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  relay.verify.mockRejectedValue(
    Object.assign(new Error('private inbox and credentials'), {
      code: 'EAUTH',
      responseCode: 535,
    }),
  );
  await expect(new SmtpEmailAdapter().verify()).rejects.toThrow('SMTP relay verification failed.');
  expect(warn.mock.calls).toEqual([['SMTP relay failure EAUTH (535).']]);
});

it('reports a delivery failure when the relay accepts no recipients', async () => {
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  relay.sendMail.mockResolvedValue({ accepted: [] });
  const mailer = new MailerService();
  await expect(
    mailer.sendVerificationEmail('test@example.test', 'verification-fixture'),
  ).rejects.toThrow('The SMTP relay did not accept the email.');
  expect(warn.mock.calls).toEqual([['SMTP relay failure EENVELOPE.']]);
});
