'use client';

import { isMockMode } from '@/lib/mock-mode';

import { useState, type FormEvent } from 'react';
import { SizeChartPreview } from '@/components/size-chart-preview';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  InfoBanner,
  Field,
  IconButton,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  SuccessBanner,
  Table,
  TableEmpty,
  Td,
  TextInput,
  Th,
  colors,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import {
  AUDIENCES,
  createSizeChart,
  deleteSizeChart,
  getAdminCategories,
  getSizeCharts,
  updateSizeChart,
  type Audience,
  type Category,
  type DimensionsMatrix,
  type PaginatedResponse,
  type SizeChart,
  type SizeChartUnit,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';

const PAGE_SIZE = 10;

interface SizeChartPageData {
  charts: PaginatedResponse<SizeChart>;
  categories: Category[];
}

export default function SizeChartsPage() {
  const [page, setPage] = useState(1);
  const [audience, setAudience] = useState<'' | Audience>('');
  const [preview, setPreview] = useState<SizeChart | null>(null);
  const [editing, setEditing] = useState<SizeChart | null>(null);
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<SizeChart | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useAsyncData<SizeChartPageData>(async () => {
    const [charts, categories] = await Promise.all([
      getSizeCharts({ page, limit: PAGE_SIZE, audience: audience || undefined }),
      getAdminCategories(),
    ]);
    return { charts, categories };
  }, [page, audience]);

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
  };

  const onSaved = (message: string) => {
    setSuccess(message);
    setActionError(null);
    closeForm();
    reload();
  };

  const remove = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await deleteSizeChart(confirmTarget.id);
      setSuccess(`“${confirmTarget.name}” was deleted.`);
      setConfirmTarget(null);
      reload();
    } catch (deleteError) {
      setActionError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="Size charts"
        description="Reusable measurement matrices. A category can reference at most one chart; charts in use cannot be deleted."
        actions={
          isMockMode() && (
            <Button
              onClick={() => {
                setCreating(true);
                setEditing(null);
              }}
            >
              New size chart
            </Button>
          )
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {!isMockMode() && (
        <InfoBanner>Size chart changes are available in development preview.</InfoBanner>
      )}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      <Card padding="1rem">
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ width: '200px' }}>
            <Field label="Audience" htmlFor="size-chart-audience-filter">
              <Select
                id="size-chart-audience-filter"
                value={audience}
                onChange={(event) => {
                  setPage(1);
                  setAudience(event.target.value as '' | Audience);
                }}
              >
                <option value="">All audiences</option>
                {AUDIENCES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        {loading && !data ? (
          <LoadingState label="Loading size charts…" />
        ) : (
          <Table label="Size charts" minWidth={820}>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Audience</Th>
                <Th>Category</Th>
                <Th>Unit</Th>
                <Th>Matrix</Th>
                <Th>Updated</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {!data || data.charts.data.length === 0 ? (
                <TableEmpty colSpan={7} message="No size charts found." />
              ) : (
                data.charts.data.map((chart) => {
                  const category = data.categories.find((item) => item.id === chart.categoryId);
                  return (
                    <tr key={chart.id}>
                      <Td style={{ fontWeight: 600, color: colors.ink }}>{chart.name}</Td>
                      <Td>{chart.audience}</Td>
                      <Td>{category?.nameTranslations.en ?? 'Global'}</Td>
                      <Td>
                        <Badge tone="info">{chart.unit}</Badge>
                      </Td>
                      <Td>
                        {chart.dimensionsMatrix.columns.length} columns ×{' '}
                        {chart.dimensionsMatrix.rows.length} rows
                      </Td>
                      <Td>{formatDateTime(chart.updatedAt)}</Td>
                      <Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <IconButton
                          icon="open"
                          label={'Preview for ' + chart.name}
                          onClick={() => setPreview(chart)}
                        />
                        {isMockMode() && (
                          <>
                            <IconButton
                              icon="edit"
                              label={'Edit ' + chart.name}
                              onClick={() => {
                                setEditing(chart);
                                setCreating(false);
                              }}
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              style={{ color: '#c53030' }}
                              onClick={() => setConfirmTarget(chart)}
                            >
                              Delete
                            </Button>
                          </>
                        )}
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        )}

        {data && (
          <Pagination
            page={data.charts.page}
            totalPages={data.charts.totalPages}
            total={data.charts.total}
            pageSize={data.charts.limit}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </Card>

      {preview && (
        <Modal open title={preview.name} onClose={() => setPreview(null)}>
          <SizeChartPreview chart={preview} />
        </Modal>
      )}
      {(creating || editing) && data && (
        <SizeChartFormModal
          key={editing?.id ?? 'new'}
          open
          chart={editing}
          categories={data.categories}
          onClose={closeForm}
          onSaved={onSaved}
        />
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Delete size chart"
        message={
          confirmTarget
            ? `Delete “${confirmTarget.name}”? This fails if any product references the chart.`
            : ''
        }
        confirmLabel="Delete"
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

interface ColumnDraft {
  key: string;
  labelEn: string;
}

interface RowDraft {
  size: string;
  values: Record<string, string>;
}

function nextColumnKey(columns: ColumnDraft[]): string {
  let index = columns.length + 1;
  while (columns.some((column) => column.key === `measure_${index}`)) index += 1;
  return `measure_${index}`;
}

function SizeChartFormModal({
  open,
  chart,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  chart: SizeChart | null;
  categories: Category[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(chart?.name ?? '');
  const [audience, setAudience] = useState<Audience>(chart?.audience ?? 'UNISEX');
  const [categoryId, setCategoryId] = useState(chart?.categoryId ?? '');
  const [unit, setUnit] = useState<SizeChartUnit>(chart?.unit ?? 'CM');
  const [columns, setColumns] = useState<ColumnDraft[]>(
    chart?.dimensionsMatrix.columns.map((column) => ({
      key: column.key,
      labelEn: column.label.en,
    })) ?? [
      { key: 'chest', labelEn: 'Chest' },
      { key: 'length', labelEn: 'Length' },
    ],
  );
  const [rows, setRows] = useState<RowDraft[]>(
    chart?.dimensionsMatrix.rows.map((row) => ({
      size: row.size,
      values: Object.fromEntries(
        Object.entries(row.values).map(([key, value]) => [key, String(value)]),
      ),
    })) ?? [
      { size: 'S', values: { chest: '', length: '' } },
      { size: 'M', values: { chest: '', length: '' } },
    ],
  );
  const [notesEn, setNotesEn] = useState(chart?.dimensionsMatrix.notes?.en ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addColumn = () => {
    const key = nextColumnKey(columns);
    setColumns((current) => [...current, { key, labelEn: `Measurement ${current.length + 1}` }]);
    setRows((current) => current.map((row) => ({ ...row, values: { ...row.values, [key]: '' } })));
  };

  const removeColumn = (key: string) => {
    if (columns.length <= 1) {
      setError('A size chart needs at least one measurement column.');
      return;
    }
    setColumns((current) => current.filter((column) => column.key !== key));
    setRows((current) =>
      current.map((row) => {
        const values = { ...row.values };
        delete values[key];
        return { ...row, values };
      }),
    );
  };

  const addRow = () => {
    const values = Object.fromEntries(columns.map((column) => [column.key, '']));
    setRows((current) => [...current, { size: '', values }]);
  };

  const removeRow = (index: number) => {
    if (rows.length <= 1) {
      setError('A size chart needs at least one size row.');
      return;
    }
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Size chart name is required.');
      return;
    }
    if (columns.some((column) => !column.labelEn.trim())) {
      setError('Every measurement column needs an English label.');
      return;
    }
    if (rows.some((row) => !row.size.trim())) {
      setError('Every size row needs a size label.');
      return;
    }

    const matrixRows: DimensionsMatrix['rows'] = [];
    for (const row of rows) {
      const values: Record<string, number> = {};
      for (const column of columns) {
        const raw = row.values[column.key]?.trim() ?? '';
        const value = Number(raw);
        if (raw === '' || !Number.isFinite(value) || value < 0 || value > 10000) {
          setError(
            `Enter a measurement between 0 and 10000 for “${row.size || 'new row'}” / “${column.labelEn}”.`,
          );
          return;
        }
        if (Math.round(value * 100) !== value * 100) {
          setError('Measurements may use at most two decimal places.');
          return;
        }
        values[column.key] = value;
      }
      matrixRows.push({ size: row.size.trim(), values });
    }

    const dimensionsMatrix: DimensionsMatrix = {
      columns: columns.map((column) => ({
        key: column.key,
        label: { en: column.labelEn.trim() },
        unit,
      })),
      rows: matrixRows,
      ...(notesEn.trim() ? { notes: { en: notesEn.trim() } } : {}),
    };

    const body = {
      name: name.trim(),
      audience,
      categoryId: categoryId || null,
      unit,
      dimensionsMatrix,
    };

    setBusy(true);
    try {
      if (chart) {
        await updateSizeChart(chart.id, body);
        onSaved(`“${body.name}” was updated.`);
      } else {
        await createSizeChart(body);
        onSaved(`“${body.name}” was created.`);
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={chart ? 'Edit size chart' : 'New size chart'}
      description="Columns define measurements; rows define sizes. Values use the chart unit."
      onClose={busy ? () => undefined : onClose}
      width={820}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="size-chart-form" disabled={busy}>
            {busy ? 'Saving…' : chart ? 'Save changes' : 'Create size chart'}
          </Button>
        </>
      }
    >
      <form id="size-chart-form" onSubmit={onSubmit}>
        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="admin-responsive-fields">
          <Field label="Name" htmlFor="size-chart-name" required>
            <TextInput
              id="size-chart-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
            />
          </Field>
          <Field label="Audience" htmlFor="size-chart-audience" required>
            <Select
              id="size-chart-audience"
              value={audience}
              onChange={(event) => setAudience(event.target.value as Audience)}
            >
              {AUDIENCES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category" htmlFor="size-chart-category">
            <Select
              id="size-chart-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">Global</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nameTranslations.en}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unit" htmlFor="size-chart-unit">
            <Select
              id="size-chart-unit"
              value={unit}
              onChange={(event) => setUnit(event.target.value as SizeChartUnit)}
            >
              <option value="CM">CM</option>
              <option value="INCH">INCH</option>
            </Select>
          </Field>
        </div>

        <div style={{ margin: '0.5rem 0 1rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.5rem',
            }}
          >
            <strong style={{ fontSize: '0.85rem', color: colors.body }}>Measurement columns</strong>
            <Button size="sm" variant="subtle" onClick={addColumn}>
              + Add column
            </Button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {columns.map((column) => (
              <div
                key={column.key}
                style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}
              >
                <code style={{ fontSize: '0.72rem', color: colors.soft, width: '90px' }}>
                  {column.key}
                </code>
                <TextInput
                  aria-label={`Label for ${column.key}`}
                  value={column.labelEn}
                  onChange={(event) =>
                    setColumns((current) =>
                      current.map((item) =>
                        item.key === column.key ? { ...item, labelEn: event.target.value } : item,
                      ),
                    )
                  }
                  maxLength={50}
                  style={{ maxWidth: '260px' }}
                />
                <Button size="sm" variant="ghost" onClick={() => removeColumn(column.key)}>
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.5rem',
            }}
          >
            <strong style={{ fontSize: '0.85rem', color: colors.body }}>Size rows</strong>
            <Button size="sm" variant="subtle" onClick={addRow}>
              + Add size
            </Button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '0.4rem', color: colors.soft }}>Size</th>
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      style={{ textAlign: 'left', padding: '0.4rem', color: colors.soft }}
                    >
                      {column.labelEn || column.key} ({unit})
                    </th>
                  ))}
                  <th style={{ width: '70px' }} />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={`row-${rowIndex}`}>
                    <td style={{ padding: '0.25rem' }}>
                      <TextInput
                        aria-label={`Size label row ${rowIndex + 1}`}
                        value={row.size}
                        onChange={(event) =>
                          setRows((current) =>
                            current.map((item, index) =>
                              index === rowIndex ? { ...item, size: event.target.value } : item,
                            ),
                          )
                        }
                        maxLength={30}
                        style={{ minWidth: '70px' }}
                      />
                    </td>
                    {columns.map((column) => (
                      <td key={column.key} style={{ padding: '0.25rem' }}>
                        <TextInput
                          aria-label={`${column.labelEn} for ${row.size || `row ${rowIndex + 1}`}`}
                          type="number"
                          min={0}
                          max={10000}
                          step="0.01"
                          value={row.values[column.key] ?? ''}
                          onChange={(event) =>
                            setRows((current) =>
                              current.map((item, index) =>
                                index === rowIndex
                                  ? {
                                      ...item,
                                      values: {
                                        ...item.values,
                                        [column.key]: event.target.value,
                                      },
                                    }
                                  : item,
                              ),
                            )
                          }
                          style={{ minWidth: '80px' }}
                        />
                      </td>
                    ))}
                    <td style={{ padding: '0.25rem' }}>
                      <Button size="sm" variant="ghost" onClick={() => removeRow(rowIndex)}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ marginTop: '1rem' }}>
          <Field label="Notes" htmlFor="size-chart-notes" hint="Optional; shown with the chart.">
            <TextInput
              id="size-chart-notes"
              value={notesEn}
              onChange={(event) => setNotesEn(event.target.value)}
              maxLength={500}
              placeholder="Garment measurements, not body measurements."
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
