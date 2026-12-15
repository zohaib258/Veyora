import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { createSuccessResponse } from '@veyora/contracts';
import { z } from 'zod';
import { RateLimit, RequirePublic } from '../iam/decorators/auth.decorators';
import { BrowserWriteGuard } from '../iam/guards/browser-write.guard';
import { RedisService } from '../redis/redis.service';

const requestSchema = z
  .object({
    messages: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant']),
            content: z.string().trim().min(1).max(1200),
          })
          .strict(),
      )
      .min(1)
      .max(7),
  })
  .strict();

const responseSchema = z.object({
  output: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

const instructions = `You are Veyora's shopping assistant. Answer in the shopper's language when possible.
Help with Veyora, fashion, styling, garment care, size guides and other everyday questions. Be concise and friendly.
For facts specifically about Veyora use only this reference. Distinguish general advice from store policy.
Veyora sells fashion for men, women, kids and accessories, with seasonal lifestyle collections.
Product pages list garment measurements, materials, current prices and available options. Compare measurements with an item that fits.
Market pricing and availability can differ. Checkout shows available delivery and payment options for the address and market.
Orders dispatch from Lahore. Domestic service depends on the address. International duties and taxes may apply separately.
Return and exchange eligibility depends on the market and product. Veyora support can review an order reference through the Contact page.
Customers use Orders to view order details and Profile for personal details and security. Addresses and Wishlist are in My account.
Never invent Veyora inventory, prices, discounts, delivery estimates, contact details, policies or order status. You have no account or order access and cannot take actions.
Direct questions that require current catalogue or private account information to the relevant storefront page. Direct unresolved Veyora questions to Contact support.
Never ask for passwords, codes, payment information or contact details. Reply in short plain text paragraphs without URLs or Markdown.`;

const privateData =
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s().-]*){10,}|\b(?:password|otp|api key|card number|verification code)\s*[:=]/i;

@Controller({ path: 'storefront/shopping-assistant', version: '1' })
@UseGuards(BrowserWriteGuard)
export class ShoppingAssistantController {
  constructor(private readonly redis: RedisService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @RequirePublic()
  @RateLimit({ limit: 8, windowSeconds: 60, scope: 'shopping-assistant' })
  async reply(@Body() body: unknown) {
    const result = requestSchema.safeParse(body);
    if (!result.success || result.data.messages.at(-1)?.role !== 'user')
      throw new BadRequestException('Enter a question to continue.');

    const messages = result.data.messages;
    if (messages.some(({ content }) => privateData.test(content)))
      throw new BadRequestException('Remove private information before sending your message.');

    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key)
      throw new ServiceUnavailableException('The shopping assistant is currently unavailable.');

    const bucket = 'veyora:ai:shopping-assistant:' + new Date().toISOString().slice(0, 10);
    const allowed = await this.redis
      .getClient()
      .eval(
        "local count = tonumber(redis.call('GET', KEYS[1]) or '0'); if count >= 100 then return 0 end; if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 86400) end; return 1",
        1,
        bucket,
      );
    if (allowed !== 1)
      throw new HttpException(
        'The shopping assistant has reached its daily limit.',
        HttpStatus.TOO_MANY_REQUESTS,
      );

    try {
      const response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.OPENAI_CHAT_MODEL?.trim() || 'gpt-5.4-mini',
          instructions,
          input: messages,
          max_output_tokens: 650,
          store: false,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) {
        const data = responseSchema.safeParse(await response.json());
        const reply =
          data.success &&
          data.data.output
            .filter(({ type }) => type === 'message')
            .flatMap(({ content }) => content ?? [])
            .filter(({ type }) => type === 'output_text')
            .map(({ text }) => text ?? '')
            .join('\n')
            .trim();
        if (reply) return createSuccessResponse({ reply: reply.slice(0, 2400) });
      }
    } catch {
      // Do not expose provider responses, credentials, or shopper messages in errors.
    }
    throw new ServiceUnavailableException(
      'The shopping assistant could not reply. Please try again.',
    );
  }
}
