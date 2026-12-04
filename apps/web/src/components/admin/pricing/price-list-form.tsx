'use client';

import { useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  CheckboxField,
  ErrorBanner,
  Field,
  FormActions,
  FormGrid,
  InfoBanner,
  LinkButton,
  Select,
  TextInput,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { fromDateInputValue, toDateInputValue } from '@/lib/format';
import { CURRENCIES, MARKET_CODES, type PriceList } from '@/lib/services/pricing.service';

export interface PriceListFormValues {
  marketCode: string;
  currencyCode: string;
  name: string;
  isActive: boolean;
  validFrom: string;
  validTo: string | null;
}

export function PriceListForm({
  initial,
  submitLabel,
  cancelHref,
  onSubmit,
}: {
  initial?: PriceList;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (values: PriceListFormValues) => Promise<void>;
}) {
  const [marketCode, setMarketCode] = useState(initial?.marketCode ?? 'PK');
  const [currencyCode, setCurrencyCode] = useState(initial?.currency.code ?? 'PKR');
  const [name, setName] = useState(initial?.name ?? '');
  const [validFrom, setValidFrom] = useState(
    toDateInputValue(initial?.validFrom ?? new Date().toISOString()),
  );
  const [validTo, setValidTo] = useState(toDateInputValue(initial?.validTo));
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scopeLocked = Boolean(initial);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Price list name is required.');
      return;
    }
    if (!validFrom) {
      setError('Valid-from date is required.');
      return;
    }
    const validFromIso = fromDateInputValue(validFrom);
    const validToIso = validTo ? fromDateInputValue(validTo) : null;
    if (!validFromIso) {
      setError('Enter a valid valid-from date.');
      return;
    }
    if (validTo && !validToIso) {
      setError('Enter a valid end date.');
      return;
    }
    if (validToIso && new Date(validToIso).getTime() <= new Date(validFromIso).getTime()) {
      setError('Valid-to must be later than valid-from.');
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        marketCode,
        currencyCode,
        name: name.trim(),
        isActive,
        validFrom: validFromIso,
        validTo: validToIso,
      });
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {!initial && (
        <InfoBanner>
          A market/currency pair has exactly one price list. Changing scope later requires a new
          list; there is no FX conversion or cross-currency fallback.
        </InfoBanner>
      )}
      <Card>
        <FormGrid>
          <Field
            label="Market"
            htmlFor="price-list-market"
            hint={scopeLocked ? 'Scope is immutable after creation.' : undefined}
            required
          >
            <Select
              id="price-list-market"
              value={marketCode}
              onChange={(event) => setMarketCode(event.target.value)}
              disabled={scopeLocked}
            >
              {MARKET_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Currency"
            htmlFor="price-list-currency"
            hint={scopeLocked ? 'Scope is immutable after creation.' : undefined}
            required
          >
            <Select
              id="price-list-currency"
              value={currencyCode}
              onChange={(event) => setCurrencyCode(event.target.value)}
              disabled={scopeLocked}
            >
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} — {currency.name}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <Field label="Name" htmlFor="price-list-name" required>
          <TextInput
            id="price-list-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            placeholder="Pakistan PKR — Retail"
          />
        </Field>
        <FormGrid>
          <Field label="Valid from" htmlFor="price-list-from" required>
            <TextInput
              id="price-list-from"
              type="date"
              value={validFrom}
              onChange={(event) => setValidFrom(event.target.value)}
            />
          </Field>
          <Field label="Valid to" htmlFor="price-list-to" hint="Leave blank for open-ended.">
            <TextInput
              id="price-list-to"
              type="date"
              value={validTo}
              onChange={(event) => setValidTo(event.target.value)}
            />
          </Field>
        </FormGrid>
        <CheckboxField
          label="Active"
          description="Inactive lists are never used for storefront price resolution."
          checked={isActive}
          onChange={setIsActive}
        />
      </Card>

      <FormActions>
        <LinkButton href={cancelHref} variant="secondary">
          Cancel
        </LinkButton>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
      </FormActions>
    </form>
  );
}
