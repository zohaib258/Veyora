'use client';
import { useState } from 'react';
import { Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';
import { apiRequest } from '@/lib/api';
import { useAsyncData } from '@/lib/use-async-data';
import { PageHeader, StatCard, ErrorBanner, LoadingState, Button } from './ui';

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
export function LiveInventory({ revision }: { revision: number }) {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [sku, setSku] = useState('');
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<Balance | null>(null);
  const [history, setHistory] = useState<Balance | null>(null);
  const [ledgerRevision, setLedgerRevision] = useState(0);
  const [pending, setPending] = useState<{
    id: string;
    requestId: string;
    delta: number;
    reason: string;
  } | null>(null);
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
    <>
      <PageHeader
        title="Inventory"
        description="Physical and reserved stock by warehouse and SKU."
      />
      {summary.error && (
        <ErrorBanner>
          {summary.error} <button onClick={summary.reload}>Retry</button>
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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setFilter(sku.trim());
          setPage(1);
        }}
      >
        <label>
          Find SKU <input value={sku} onChange={(e) => setSku(e.target.value)} />
        </label>
        <button>Search</button>
      </form>
      {stock.error && (
        <ErrorBanner>
          {stock.error} <button onClick={stock.reload}>Retry</button>
        </ErrorBanner>
      )}
      {stock.loading ? (
        <LoadingState />
      ) : (
        stock.data && (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <caption>Warehouse balances</caption>
                <thead>
                  <tr>
                    {['SKU', 'Warehouse', 'Physical', 'Reserved', 'Available', 'Actions'].map(
                      (k) => (
                        <th key={k}>{k}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {stock.data.rows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">{row.variant.sku}</th>
                      <td>{row.warehouse.code}</td>
                      <td>{row.onHandQuantity}</td>
                      <td>{row.reservedQuantity}</td>
                      <td>{row.onHandQuantity - row.reservedQuantity}</td>
                      <td>
                        <Button variant="ghost" onClick={() => setHistory(row)}>
                          History
                        </Button>
                        {can(Permission.INVENTORY_ADJUST) && (
                          <button
                            disabled={Boolean(pending) || sending}
                            onClick={() => {
                              setEditing(row);
                              setNotice('');
                              setFailure('');
                            }}
                          >
                            Adjust
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!stock.data.total && <p>No balances match this search.</p>}
            {page > 1 && <button onClick={() => setPage(page - 1)}>Previous</button>}{' '}
            {page * stock.data.limit < stock.data.total && (
              <button onClick={() => setPage(page + 1)}>Next</button>
            )}
          </>
        )
      )}
      {history && (
        <InventoryHistory
          key={history.id}
          balance={history}
          revision={ledgerRevision}
          onClose={() => setHistory(null)}
        />
      )}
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
            setPending({ id: editing.id, requestId: crypto.randomUUID(), delta, reason });
          }}
        >
          <h2>Adjust {editing.variant.sku}</h2>
          <label>
            Quantity to add or subtract{' '}
            <input type="number" name="delta" min="-1000000" max="1000000" step="1" required />
          </label>
          <label>
            Reason <input name="reason" required maxLength={500} />
          </label>
          <button>Review adjustment</button>
          <button type="button" onClick={() => setEditing(null)}>
            Cancel
          </button>
        </form>
      )}
      {pending && (
        <section>
          <p>
            Record {pending.delta > 0 ? '+' : ''}
            {pending.delta} units for {editing?.variant.sku}? {pending.reason}
          </p>
          <Button disabled={sending} onClick={confirm}>
            Confirm adjustment
          </Button>{' '}
          <button disabled={sending} onClick={() => setPending(null)}>
            Back
          </button>
        </section>
      )}
      {failure && <ErrorBanner>{failure}</ErrorBanner>}
      {notice && <p role="status">{notice}</p>}
    </>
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
    <section className="admin-stock-history" aria-label="Stock movement history">
      <h2>Stock history for {balance.variant.sku}</h2>
      <p>Warehouse {balance.warehouse.code}</p>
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
        <div className="admin-scroll-table">
          <table>
            <thead>
              <tr>
                <th>Recorded</th>
                <th>Movement</th>
                <th>Change</th>
                <th>Balance</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {state.data.rows.map((movement) => (
                <tr key={movement.id}>
                  <td>{new Date(movement.createdAt).toLocaleString()}</td>
                  <td>{movement.movementType.toLowerCase().replaceAll('_', ' ')}</td>
                  <td>
                    {movement.quantityDelta > 0 ? '+' : ''}
                    {movement.quantityDelta}
                  </td>
                  <td>{movement.balanceAfter}</td>
                  <td>{movement.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No stock movements recorded.</p>
      )}
      <nav aria-label="Stock history pages">
        {page > 1 && (
          <Button variant="ghost" onClick={() => setPage(page - 1)}>
            Previous
          </Button>
        )}
        {state.data && page * state.data.limit < state.data.total && (
          <Button variant="ghost" onClick={() => setPage(page + 1)}>
            Next
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Close history
        </Button>
      </nav>
    </section>
  );
}
