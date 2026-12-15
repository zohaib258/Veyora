import { expect, it } from 'vitest';
import { answerVeyoraQuestion } from '../src/lib/veyora-support';

it('answers multiple recognized topics with the corresponding Veyora destinations', () => {
  expect(
    answerVeyoraQuestion('Can I return this and where are my orders?').map((answer) => answer.href),
  ).toEqual(['/shipping-returns', '/orders']);
});

it('links product searches to the live catalogue', () => {
  expect(answerVeyoraQuestion('Do you have navy shirts?')[0].href).toBe('/shop?q=navy%20shirts');
});

it('routes unknown questions to support and avoids echoing personal information', () => {
  expect(answerVeyoraQuestion('When does the Karachi branch open?')[0].href).toBe('/contact');
  const answers = answerVeyoraQuestion('Find the order for someone@example.test');
  expect(answers[0].href).toBe('/account');
  expect(JSON.stringify(answers)).not.toContain('someone@example.test');
});
