'use client';
import { useState } from 'react';
import { Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { apiRequest } from '@/lib/api';
import { useAsyncData } from '@/lib/use-async-data';
import { AdminIcon } from './admin-icon';
import {
  PageHeader,
  StatCard,
  ErrorBanner,
  LoadingState,
  Button,
  Card,
  Field,
  FormActions,
  IconButton,
  Modal,
  Pagination,
  SuccessBanner,
  Table,
  TableEmpty,
  Td,
  TextInput,
  Th,
} from './ui';

interface Balance {
  id: string;
  onHandQuantity: number;
  reservedQuantity: number;
  warehouse: { code: string };
  variant: { sku: string; colorName: string; sizeLabel: string };
}
interface Summary {
  products: number;
  variants: number;
  onHand: number;
  reserved: number;
  available: number;
}
interface Movement {
  id: string;
  movementType: string;
  quantityDelta: number;
  balanceAfter: number;
  notes: string | null;
  createdAt: string;
}
export function LiveInventory({
  revision,
  initialSku = '',
}: {
  revision: number;
  initialSku?: string;
}) {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [sku, setSku] = useState(initialSku);
  const [filter, setFilter] = useState(initialSku);
  const [editing, setEditing] = useState<Balance | null>(null);
  const [history, setHistory] = useState<Balance | null>(null);
  const [ledgerRevision, setLedgerRevision] = useState(0);
  const [pending, setPending] = useState<{
    id: string;
    requestId: string;
    delta: number;
    reason: string;
  } | null>(null);
  const [draft, setDraft] = useState({ delta: '', reason: '' });
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const allowed = can(Permission.INVENTORY_READ);
  const summary = useAsyncData(
    () => (allowed ? apiRequest<Summary>('/admin/inventory/summary') : Promise.resolve(null)),
    [allowed, revision],
  );
  const stock = useAsyncData(
    () =>
      allowed
        ? apiRequest<{ rows: Balance[]; total: number; limit: number }>(
            '/admin/inventory?' + new URLSearchParams({ page: String(page), sku: filter }),
          )
        : Promise.resolve(null),
    [allowed, page, filter, revision],
  );
  async function confirm() {
    if (!pending || sending) return;
    setSending(true);
    setFailure('');
    try {
      await apiRequest('/admin/inventory/' + pending.id + '/adjustments', {
        method: 'POST',
        body: { requestId: pending.requestId, delta: pending.delta, reason: pending.reason },
      });
      setPending(null);
      setEditing(null);
      setNotice('Stock adjustment recorded.');
      summary.reload();
      stock.reload();
      setLedgerRevision((current) => current + 1);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Unable to record stock adjustment.');
    } finally {
      setSending(false);
    }
  }
  if (!allowed) return <p>Inventory reporting requires inventory read access.</p>;
  return (
    <div className="admin-section-stack">
      <PageHeader
        title="Inventory"
        description="Physical and reserved stock by warehouse and SKU."
      />
      {summary.error && (
        <ErrorBanner>
          {summary.error}{' '}
          <Button variant="secondary" size="sm" onClick={summary.reload}>
            Retry
          </Button>
        </ErrorBanner>
      )}
      {summary.loading ? (
        <LoadingState />
      ) : (
        summary.data && (
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit,minmax(146px,1fr))',
            }}
          >
            {(
              [
                ['Products', 'products'],
                ['Variants', 'variants'],
                ['Physical units', 'onHand'],
                ['Reserved units', 'reserved'],
                ['Available units', 'available'],
              ] as const
            ).map(([label, key]) => (
              <StatCard key={key} label={label} value={summary.data![key]} />
            ))}
          </div>
        )
      )}
      <Card id="warehouse-balances" title="Warehouse balances">
        {notice && <SuccessBanner>{notice}</SuccessBanner>}
        <form
          className="admin-toolbar admin-stock-search"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter(sku.trim());
            setPage(1);
          }}
        >
          <Field label="Find SKU" htmlFor="stock-sku">
            <TextInput
              id="stock-sku"
              type="search"
              maxLength={64}
              placeholder="e.g. VY-AIC01-DI-L"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
            />
          </Field>
          <Button type="submit">
            <AdminIcon name="search" /> Search
          </Button>
          {filter && (
            <Button
              variant="secondary"
              onClick={() => {
                setSku('');
                setFilter('');
                setPage(1);
              }}
            >
              Clear search
            </Button>
          )}
        </form>
        {stock.error && (
          <ErrorBanner>
            {stock.error}{' '}
            <Button variant="secondary" size="sm" onClick={stock.reload}>
              Retry
            </Button>
          </ErrorBanner>
        )}
        {stock.loading ? (
          <LoadingState />
        ) : (
          stock.data && (
            <>
              <Table label="Warehouse balances" minWidth={720}>
                <thead>
                  <tr>
                    {['SKU', 'Warehouse', 'Physical', 'Reserved', 'Available', 'Actions'].map(
                      (k) => (
                        <Th key={k}>{k}</Th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {stock.data.rows.length === 0 && (
                    <TableEmpty colSpan={6} message="No balances match this search." />
                  )}
                  {stock.data.rows.map((row) => (
                    <tr key={row.id}>
                      <Th scope="row">{row.variant.sku}</Th>
                      <Td>{row.warehouse.code}</Td>
                      <Td>{row.onHandQuantity}</Td>
                      <Td>{row.reservedQuantity}</Td>
                      <Td>{row.onHandQuantity - row.reservedQuantity}</Td>
                      <Td>
                        <div className="admin-row-actions">
                          <IconButton
                            icon="history"
                            label={'Stock history for ' + row.variant.sku}
                            onClick={() => setHistory(row)}
                          />
                          {can(Permission.INVENTORY_ADJUST) && (
                            <IconButton
                              icon="edit"
                              label={'Adjust stock for ' + row.variant.sku}
                              disabled={Boolean(pending) || sending}
                              onClick={() => {
                                setDraft({ delta: '', reason: '' });
                                setEditing(row);
                                setNotice('');
                                setFailure('');
                              }}
                            />
                          )}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination
                page={page}
                totalPages={Math.ceil(stock.data.total / stock.data.limit)}
                total={stock.data.total}
                pageSize={stock.data.limit}
                onPageChange={setPage}
              />
            </>
          )
        )}
      </Card>
      {history && (
        <InventoryHistory
          key={history.id}
          balance={history}
          revision={ledgerRevision}
          onClose={() => setHistory(null)}
        />
      )}
      <Modal
        open={Boolean(editing)}
        title={editing ? 'Adjust ' + editing.variant.sku : 'Adjust stock'}
        onClose={() => {
          if (!sending) {
            setPending(null);
            setEditing(null);
          }
        }}
      >
        {failure && <ErrorBanner>{failure}</ErrorBanner>}
        {editing && !pending && (
          <form
            key={editing.id}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const delta = Number(form.get('delta'));
              const reason = String(form.get('reason') ?? '').trim();
              if (!Number.isSafeInteger(delta) || !delta || !reason) {
                setFailure('Enter a nonzero quantity and a reason.');
                return;
              }
              setFailure('');
              setDraft({ delta: String(delta), reason });
              setPending({ id: editing.id, requestId: crypto.randomUUID(), delta, reason });
            }}
          >
            <Field label="Quantity to add or subtract" htmlFor="adjust-quantity">
              <TextInput
                id="adjust-quantity"
                defaultValue={draft.delta}
                type="number"
                name="delta"
                min="-1000000"
                max="1000000"
                step="1"
                required
              />
            </Field>
            <Field label="Reason" htmlFor="adjust-reason">
              <TextInput
                id="adjust-reason"
                defaultValue={draft.reason}
                name="reason"
                required
                maxLength={500}
              />
            </Field>
            <FormActions>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit">Review adjustment</Button>
            </FormActions>
          </form>
        )}
        {pending && (
          <section>
            <p>
              Record {pending.delta > 0 ? '+' : ''}
              {pending.delta} units for {editing?.variant.sku}? {pending.reason}
            </p>
            <FormActions>
              <Button variant="secondary" disabled={sending} onClick={() => setPending(null)}>
                Back
              </Button>
              <Button disabled={sending} onClick={confirm}>
                {sending ? 'Recording…' : 'Confirm adjustment'}
              </Button>
            </FormActions>
          </section>
        )}
      </Modal>
    </div>
  );
}

function InventoryHistory({
  balance,
  revision,
  onClose,
}: {
  balance: Balance;
  revision: number;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const state = useAsyncData(
    () =>
      apiRequest<{ rows: Movement[]; total: number; limit: number }>(
        '/admin/inventory/' + balance.id + '/movements?page=' + page,
      ),
    [balance.id, page, revision],
  );
  return (
    <Modal
      open
      title={'Stock history for ' + balance.variant.sku}
      description={'Warehouse ' + balance.warehouse.code}
      onClose={onClose}
    >
      {state.loading ? (
        <LoadingState />
      ) : state.error ? (
        <ErrorBanner>
          {state.error}{' '}
          <Button variant="ghost" onClick={state.reload}>
            Retry
          </Button>
        </ErrorBanner>
      ) : state.data?.rows.length ? (
        <Table label="Stock movements" minWidth={630}>
          <thead>
            <tr>
              <Th>Recorded</Th>
              <Th>Movement</Th>
              <Th>Change</Th>
              <Th>Balance</Th>
              <Th>Notes</Th>
            </tr>
          </thead>
          <tbody>
            {state.data.rows.map((movement) => (
              <tr key={movement.id}>
                <Td>{new Date(movement.createdAt).toLocaleString()}</Td>
                <Td>{movement.movementType.toLowerCase().replaceAll('_', ' ')}</Td>
                <Td>
                  {movement.quantityDelta > 0 ? '+' : ''}
                  {movement.quantityDelta}
                </Td>
                <Td>{movement.balanceAfter}</Td>
                <Td>{movement.notes || '—'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p>No stock movements recorded.</p>
      )}
      {state.data && (
        <Pagination
          page={page}
          totalPages={Math.ceil(state.data.total / state.data.limit)}
          total={state.data.total}
          pageSize={state.data.limit}
          onPageChange={setPage}
        />
      )}
    </Modal>
  );
}
