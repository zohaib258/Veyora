/**
 * Shared admin UI primitives.
 *
 * The Veyora web app deliberately uses inline styles rather than a CSS
 * framework. These primitives centralise the palette, spacing, and form
 * treatment so every Phase 4 admin page stays visually consistent with the
 * Phase 3 auth/storefront baseline.
 */

'use client';

import Link from 'next/link';
import {
  useEffect,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export const colors = {
  ink: '#1a202c',
  body: '#2d3748',
  muted: '#4a5568',
  soft: '#718096',
  border: '#e2e8f0',
  borderStrong: '#cbd5e0',
  surface: '#ffffff',
  canvas: '#f7fafc',
  subtle: '#edf2f7',
  accent: '#2b6cb0',
  success: '#22543d',
  successBg: '#c6f6d5',
  warning: '#744210',
  warningBg: '#fefcbf',
  danger: '#822727',
  dangerBg: '#fed7d7',
  info: '#2a4365',
  infoBg: '#bee3f8',
  purple: '#44337a',
  purpleBg: '#e9d8fd',
} as const;

// ── Layout ────────────────────────────────────────────────────────────────────

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: '1rem',
        marginBottom: '1.5rem',
      }}
    >
      <div style={{ minWidth: 0 }}>
        {eyebrow && (
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.09em',
              textTransform: 'uppercase',
              color: colors.soft,
              marginBottom: '0.3rem',
            }}
          >
            {eyebrow}
          </div>
        )}
        <h1 style={{ margin: 0, fontSize: '1.6rem', lineHeight: 1.2, color: colors.ink }}>
          {title}
        </h1>
        {description && (
          <p style={{ margin: '0.4rem 0 0', color: colors.muted, fontSize: '0.925rem' }}>
            {description}
          </p>
        )}
      </div>
      {actions && <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  style,
  padding = '1.25rem',
}: {
  children: ReactNode;
  style?: CSSProperties;
  padding?: string;
}) {
  return (
    <section
      style={{
        background: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: '10px',
        padding,
        ...style,
      }}
    >
      {children}
    </section>
  );
}

export function SectionTitle({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        marginBottom: '1rem',
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: '1.05rem', color: colors.ink }}>{title}</h2>
        {description && (
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: colors.soft }}>
            {description}
          </p>
        )}
      </div>
      {actions}
    </div>
  );
}

// ── Buttons and links ─────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'subtle';
type ButtonSize = 'sm' | 'md';

function buttonStyle(variant: ButtonVariant, size: ButtonSize): CSSProperties {
  const base: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.35rem',
    border: '1px solid transparent',
    borderRadius: '6px',
    fontWeight: 600,
    cursor: 'pointer',
    textDecoration: 'none',
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
    fontSize: size === 'sm' ? '0.8rem' : '0.875rem',
    padding: size === 'sm' ? '0.4rem 0.65rem' : '0.55rem 0.95rem',
  };
  switch (variant) {
    case 'primary':
      return { ...base, background: colors.ink, color: '#fff' };
    case 'secondary':
      return { ...base, background: '#fff', color: colors.ink, borderColor: colors.borderStrong };
    case 'danger':
      return { ...base, background: '#c53030', color: '#fff' };
    case 'ghost':
      return {
        ...base,
        background: 'transparent',
        color: colors.accent,
        borderColor: colors.borderStrong,
      };
    case 'subtle':
      return {
        ...base,
        background: colors.subtle,
        color: colors.body,
        borderColor: colors.borderStrong,
      };
  }
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'primary',
  size = 'md',
  style,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      style={{ ...buttonStyle(variant, size), opacity: rest.disabled ? 0.55 : 1, ...style }}
      {...rest}
    />
  );
}

export function LinkButton({
  href,
  children,
  variant = 'primary',
  size = 'md',
  style,
}: {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  style?: CSSProperties;
}) {
  return (
    <Link href={href} style={{ ...buttonStyle(variant, size), ...style }}>
      {children}
    </Link>
  );
}

// ── Status badges ─────────────────────────────────────────────────────────────

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

const badgeTones: Record<BadgeTone, { background: string; color: string }> = {
  neutral: { background: colors.subtle, color: colors.body },
  success: { background: colors.successBg, color: colors.success },
  warning: { background: colors.warningBg, color: colors.warning },
  danger: { background: colors.dangerBg, color: colors.danger },
  info: { background: colors.infoBg, color: colors.info },
  purple: { background: colors.purpleBg, color: colors.purple },
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.18rem 0.5rem',
        borderRadius: '999px',
        fontSize: '0.72rem',
        fontWeight: 700,
        letterSpacing: '0.02em',
        ...badgeTones[tone],
      }}
    >
      {children}
    </span>
  );
}

// ── Form controls ─────────────────────────────────────────────────────────────

const controlStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.55rem 0.7rem',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: '6px',
  fontSize: '0.9rem',
  color: colors.ink,
  background: '#fff',
  fontFamily: 'inherit',
};

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div style={{ marginBottom: '0.9rem' }}>
      <label
        htmlFor={htmlFor}
        style={{
          display: 'block',
          fontSize: '0.82rem',
          fontWeight: 600,
          color: colors.body,
          marginBottom: '0.3rem',
        }}
      >
        {label}
        {required && <span style={{ color: '#c53030' }}> *</span>}
      </label>
      {children}
      {hint && !error && (
        <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: colors.soft }}>{hint}</div>
      )}
      {error && (
        <div style={{ marginTop: '0.25rem', fontSize: '0.78rem', color: '#c53030' }}>{error}</div>
      )}
    </div>
  );
}

export function TextInput({ style, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input style={{ ...controlStyle, ...style }} {...rest} />;
}

export function TextArea({
  style,
  rows = 4,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea rows={rows} style={{ ...controlStyle, resize: 'vertical', ...style }} {...rest} />
  );
}

export function Select({ style, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select style={{ ...controlStyle, ...style }} {...rest}>
      {children}
    </select>
  );
}

export function CheckboxField({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      style={{
        display: 'flex',
        gap: '0.55rem',
        alignItems: 'flex-start',
        padding: '0.55rem 0.65rem',
        border: `1px solid ${colors.border}`,
        borderRadius: '6px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        background: checked ? '#f0f7ff' : '#fff',
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        style={{ marginTop: '0.15rem' }}
      />
      <span>
        <span
          style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: colors.body }}
        >
          {label}
        </span>
        {description && (
          <span
            style={{
              display: 'block',
              fontSize: '0.75rem',
              color: colors.soft,
              marginTop: '0.1rem',
            }}
          >
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

export function FormGrid({ children, columns = 2 }: { children: ReactNode; columns?: 1 | 2 | 3 }) {
  return (
    <div className="veyora-form-grid" data-columns={String(columns)}>
      {children}
    </div>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: '0.5rem',
        justifyContent: 'flex-end',
        borderTop: `1px solid ${colors.border}`,
        marginTop: '1.25rem',
        paddingTop: '1rem',
      }}
    >
      {children}
    </div>
  );
}

// ── Tables ────────────────────────────────────────────────────────────────────

export function Table({ children, minWidth = 720 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', minWidth, borderCollapse: 'collapse', fontSize: '0.875rem' }}>
        {children}
      </table>
    </div>
  );
}

export function Th({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return (
    <th
      style={{
        textAlign: 'left',
        padding: '0.6rem 0.7rem',
        background: colors.canvas,
        borderBottom: `1px solid ${colors.border}`,
        color: colors.muted,
        fontSize: '0.72rem',
        fontWeight: 700,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  style,
  colSpan,
}: {
  children?: ReactNode;
  style?: CSSProperties;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      style={{
        padding: '0.7rem',
        borderBottom: `1px solid ${colors.border}`,
        color: colors.body,
        verticalAlign: 'middle',
        ...style,
      }}
    >
      {children}
    </td>
  );
}

export function TableEmpty({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <Td colSpan={colSpan} style={{ textAlign: 'center', padding: '2rem', color: colors.soft }}>
        {message}
      </Td>
    </tr>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  disabled,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        marginTop: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <span style={{ fontSize: '0.8rem', color: colors.soft }}>
        Page {page} of {Math.max(1, totalPages)} · {total} total
      </span>
      <div style={{ display: 'flex', gap: '0.4rem' }}>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

// ── Feedback ──────────────────────────────────────────────────────────────────

const bannerBase: CSSProperties = {
  padding: '0.65rem 0.8rem',
  borderRadius: '6px',
  fontSize: '0.85rem',
  marginBottom: '1rem',
  border: '1px solid transparent',
};

export function ErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      style={{
        ...bannerBase,
        background: colors.dangerBg,
        color: colors.danger,
        borderColor: '#feb2b2',
      }}
    >
      {children}
    </div>
  );
}

export function SuccessBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      style={{
        ...bannerBase,
        background: colors.successBg,
        color: colors.success,
        borderColor: '#9ae6b4',
      }}
    >
      {children}
    </div>
  );
}

export function InfoBanner({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        ...bannerBase,
        background: colors.infoBg,
        color: colors.info,
        borderColor: '#90cdf4',
      }}
    >
      {children}
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div style={{ padding: '2.5rem', textAlign: 'center', color: colors.soft, fontSize: '0.9rem' }}>
      {label}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
      <div style={{ fontSize: '1.05rem', fontWeight: 600, color: colors.body }}>{title}</div>
      {description && (
        <div style={{ marginTop: '0.35rem', fontSize: '0.85rem', color: colors.soft }}>
          {description}
        </div>
      )}
      {action && <div style={{ marginTop: '1rem' }}>{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  href?: string;
}) {
  const content = (
    <>
      <div
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          color: colors.soft,
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: '1.7rem', fontWeight: 700, color: colors.ink, marginTop: '0.35rem' }}>
        {value}
      </div>
      {hint && (
        <div style={{ fontSize: '0.78rem', color: colors.soft, marginTop: '0.25rem' }}>{hint}</div>
      )}
    </>
  );
  const style: CSSProperties = {
    display: 'block',
    background: colors.surface,
    border: `1px solid ${colors.border}`,
    borderRadius: '10px',
    padding: '1rem 1.1rem',
    textDecoration: 'none',
  };
  return href ? (
    <Link href={href} style={style}>
      {content}
    </Link>
  ) : (
    <div style={style}>{content}</div>
  );
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        gap: '0.25rem',
        borderBottom: `1px solid ${colors.border}`,
        marginBottom: '1.25rem',
        overflowX: 'auto',
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            style={{
              padding: '0.55rem 0.85rem',
              border: 'none',
              borderBottom: selected ? `2px solid ${colors.ink}` : '2px solid transparent',
              background: 'transparent',
              color: selected ? colors.ink : colors.soft,
              fontWeight: selected ? 700 : 500,
              fontSize: '0.875rem',
              cursor: 'pointer',
              marginBottom: '-1px',
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = 560,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const onOverlayMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div
      onMouseDown={onOverlayMouseDown}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(26, 32, 44, 0.55)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '4vh 1rem',
        zIndex: 1000,
        overflowY: 'auto',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          width: '100%',
          maxWidth: `${width}px`,
          background: colors.surface,
          borderRadius: '10px',
          boxShadow: '0 20px 45px rgba(0,0,0,0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '1.1rem 1.25rem',
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', color: colors.ink }}>{title}</h2>
            {description && (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: colors.soft }}>
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              fontSize: '1.25rem',
              lineHeight: 1,
              cursor: 'pointer',
              color: colors.soft,
              padding: '0.1rem 0.25rem',
            }}
          >
            ×
          </button>
        </div>
        <div style={{ padding: '1.25rem' }}>{children}</div>
        {footer && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.5rem',
              padding: '0.9rem 1.25rem',
              borderTop: `1px solid ${colors.border}`,
              background: colors.canvas,
              borderRadius: '0 0 10px 10px',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={busy ? () => undefined : onCancel}
      width={440}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: '0.9rem', color: colors.body, lineHeight: 1.55 }}>
        {message}
      </p>
    </Modal>
  );
}
