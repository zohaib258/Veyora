import { SmtpEmailAdapter } from './mailer.service';

async function main(): Promise<void> {
  const { EMAIL_PROVIDER, SMTP_HOST, SMTP_USER, SMTP_PASSWORD } = process.env;
  if (
    EMAIL_PROVIDER !== 'smtp' ||
    !SMTP_HOST?.trim() ||
    !SMTP_USER?.trim() ||
    !SMTP_PASSWORD?.trim()
  ) {
    console.error(
      'Set EMAIL_PROVIDER=smtp, SMTP_HOST, SMTP_USER and SMTP_PASSWORD in this session.',
    );
    process.exitCode = 1;
    return;
  }
  try {
    await new SmtpEmailAdapter().verify();
    console.log('SMTP connection and login verified.');
  } catch {
    process.exitCode = 1;
  }
}

void main();
