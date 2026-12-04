'use client';

import { useState, type ComponentPropsWithoutRef } from 'react';

export function PasswordInput({
  revealLabel = 'password',
  ...props
}: Omit<ComponentPropsWithoutRef<'input'>, 'type'> & { revealLabel?: string }) {
  const [visible, setVisible] = useState(false);
  const label = (visible ? 'Hide ' : 'Show ') + revealLabel;

  return (
    <span className="veyora-password-field">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        disabled={props.disabled}
        aria-label={label}
        title={label}
        onClick={() => setVisible((current) => !current)}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.5" />
          {visible && <path d="m4 4 16 16" />}
        </svg>
      </button>
    </span>
  );
}
