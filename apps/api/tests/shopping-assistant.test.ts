import Redis from 'ioredis';
import { afterEach, expect, it, vi } from 'vitest';
import { RedisService } from '../src/redis/redis.service';
import { ShoppingAssistantController } from '../src/storefront/shopping-assistant.controller';

const question = { messages: [{ role: 'user', content: 'How do I style a blazer?' }] };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('does not call the provider without server credentials or with private input', async () => {
  vi.stubEnv('OPENAI_API_KEY', '');
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const assistant = new ShoppingAssistantController(new RedisService());
  await expect(assistant.reply(question)).rejects.toMatchObject({ status: 503 });
  await expect(
    assistant.reply({ messages: [{ role: 'user', content: 'Contact me at user@example.test' }] }),
  ).rejects.toMatchObject({ status: 400 });
  expect(fetcher).not.toHaveBeenCalled();
});

it('returns a provider answer and stops calling the provider when the shared allowance is exhausted', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  vi.stubEnv('OPENAI_CHAT_MODEL', '');
  const redis = new RedisService();
  const client = new Redis({ lazyConnect: true });
  vi.spyOn(redis, 'getClient').mockReturnValue(client);
  vi.spyOn(client, 'eval').mockResolvedValueOnce(1).mockResolvedValueOnce(0);
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({
      output: [
        { type: 'reasoning' },
        {
          type: 'message',
          content: [{ type: 'output_text', text: 'Try a knit top and straight trousers.' }],
        },
      ],
    }),
  );
  vi.stubGlobal('fetch', fetcher);
  const assistant = new ShoppingAssistantController(redis);
  await expect(assistant.reply(question)).resolves.toMatchObject({
    data: { reply: 'Try a knit top and straight trousers.' },
  });
  expect(fetcher).toHaveBeenCalledWith(
    'https://api.openai.com/v1/responses',
    expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"store":false'),
    }),
  );
  await expect(assistant.reply(question)).rejects.toMatchObject({ status: 429 });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
