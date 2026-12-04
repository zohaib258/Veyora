'use client';

import { useState, type FormEvent } from 'react';
import { SizeChartPreview } from '@/components/size-chart-preview';
import { saveProductMeasurements, type Product } from '@/lib/services/catalogue.service';
import { getErrorMessage } from '@/lib/errors';
import { Button, Card, ErrorBanner, Field, SectionTitle, TextArea, TextInput } from '../ui';

export function ProductMeasurements({
  product,
  editable,
  onSaved,
}: {
  product: Product;
  editable: boolean;
  onSaved: () => void;
}) {
  const chart = product.sizeChart;
  const matrix = chart?.dimensionsMatrix;
  const [headings, setHeadings] = useState(
    matrix?.columns.map((column) => column.label.en).join(' | ') ?? '',
  );
  const [lines, setLines] = useState(
    matrix?.rows
      .map((row) =>
        [
          row.size,
          ...matrix.columns.map((column) => {
            const value = row.values[column.key];
            return column.unit === 'INCH' && value !== undefined
              ? Number((value * 2.54).toFixed(2))
              : value;
          }),
        ].join(' | '),
      )
      .join('\n') ?? '',
  );
  const [notes, setNotes] = useState(matrix?.notes?.en ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const columns = headings.split('|').map((value) => value.trim());
    const rows = lines
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map((line) => {
        const [size, ...values] = line.split('|').map((value) => value.trim());
        return { size, values: values.map(Number) };
      });
    setError('');
    if (
      columns.some((value) => !value) ||
      !rows.length ||
      rows.some(
        (row) =>
          !row.size ||
          row.values.length !== columns.length ||
          row.values.some((value) => !Number.isFinite(value) || value <= 0),
      )
    ) {
      setError('Enter one positive number per column on every size row.');
      return;
    }
    setBusy(true);
    try {
      await saveProductMeasurements(product.id, { columns, rows, notes });
      onSaved();
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle title="Garment measurements" />
      {chart ? <SizeChartPreview chart={chart} /> : <p>No size chart is attached.</p>}
      {editable && (
        <form onSubmit={save}>
          <Field
            label="Column headings"
            htmlFor="measurement-columns"
            hint="Separate headings with a vertical bar."
          >
            <TextInput
              required
              id="measurement-columns"
              value={headings}
              onChange={(e) => setHeadings(e.target.value)}
              placeholder="Chest circumference | Back length"
            />
          </Field>
          <Field
            label="Size rows in centimetres"
            htmlFor="measurement-rows"
            hint="Enter a size and one measurement per heading on each line."
          >
            <TextArea
              required
              id="measurement-rows"
              value={lines}
              onChange={(e) => setLines(e.target.value)}
              placeholder={'S | 98 | 66\nM | 104 | 69'}
            />
          </Field>
          <Field label="How to measure" htmlFor="measurement-notes">
            <TextArea
              required
              id="measurement-notes"
              maxLength={1500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save measurements'}
          </Button>
        </form>
      )}
    </Card>
  );
}
