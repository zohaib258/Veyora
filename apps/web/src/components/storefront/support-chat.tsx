'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { answerVeyoraQuestion, type SupportAnswer } from '@/lib/veyora-support';
import { AccountDialog } from './account-dialog';

const suggestions = ['How does delivery work?', 'How do returns work?', 'Where are my orders?'];

export function SupportChat() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [exchanges, setExchanges] = useState<SupportAnswer[][]>([]);
  const log = useRef<HTMLDivElement>(null);

  function ask(input: string) {
    const value = input.trim();
    if (!value) return;
    setExchanges((previous) => [...previous.slice(-5), answerVeyoraQuestion(value)]);
    setQuestion('');
    requestAnimationFrame(() =>
      log.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(question);
  }

  return (
    <>
      <button
        type="button"
        className="store-button store-chat-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M20 11.5a8 8 0 0 1-8 8H4l1.5-4A8 8 0 1 1 20 11.5Z" />
        </svg>
        Help chat
      </button>
      {open && (
        <AccountDialog title="Veyora help chat" onDismiss={() => setOpen(false)}>
          <div className="store-chat">
            <p>
              Ask about products, your account, delivery or returns. Keep personal and payment
              details out of the chat.
            </p>
            {!exchanges.length && (
              <div className="store-chat-suggestions" aria-label="Suggested questions">
                {suggestions.map((value) => (
                  <button
                    key={value}
                    className="store-button store-button-outline"
                    type="button"
                    onClick={() => ask(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
            )}
            <div ref={log} role="log" aria-label="Veyora replies" className="store-chat-log">
              {exchanges.map((answers, index) => (
                <article className="store-chat-reply" key={index}>
                  {answers.map(({ text, label, href }) => (
                    <div key={label}>
                      <p>{text}</p>
                      <Link href={href} onClick={() => setOpen(false)}>
                        {label} →
                      </Link>
                    </div>
                  ))}
                </article>
              ))}
            </div>
            <form onSubmit={submit} className="store-chat-form">
              <label htmlFor="veyora-chat-question">Your question</label>
              <div>
                <input
                  id="veyora-chat-question"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  maxLength={280}
                  placeholder="For example, how do I choose a size?"
                />
                <button className="store-button" disabled={!question.trim()}>
                  Send
                </button>
              </div>
            </form>
          </div>
        </AccountDialog>
      )}
    </>
  );
}
