'use client';

import { Permission } from '@veyora/types';
import { usePermissions } from '@/lib/permissions';

import Link from 'next/link';
import { useState } from 'react';
import {
  Badge,
  Card,
  ErrorBanner,
  Field,
  LinkButton,
  LoadingState,
  PageHeader,
  Pagination,
  Select,
  Table,
  TableEmpty,
  Td,
  Th,
  colors,
} from '@/components/admin/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  CURRENCIES,
  MARKET_CODES,
  getPriceLists,
  type PaginatedResponse,
  type PriceList,
} from '@/lib/services/pricing.service';
import { useAsyncData } from '@/lib/use-async-data';

const PAGE_SIZE = 10;

export default function PricingPage() {
  const { can } = usePermissions();
  const [page, setPage] = useState(1);
  const [marketCode, setMarketCode] = useState('');
  const [currencyCode, setCurrencyCode] = useState('');
  const [isActive, setIsActive] = useState<'' | 'true' | 'false'>('');

  const { data, loading, error } = useAsyncData<PaginatedResponse<PriceList>>(
    () =>
      getPriceLists({
        page,
        limit: PAGE_SIZE,
        marketCode: marketCode || undefined,
        currencyCode: currencyCode || undefined,
        isActive: isActive === '' ? undefined : isActive === 'true',
      }),
    [page, marketCode, currencyCode, isActive],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Multi-market pricing"
        title="Price lists"
        description="Each market/currency pair has exactly one list. Storefront resolution uses the exact list only — no FX conversion or fallback."
        actions={
          can(Permission.CATALOG_WRITE) ? (
            <LinkButton href="/admin/pricing/new">New price list</LinkButton>
          ) : undefined
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Card padding="1rem">
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ width: '140px' }}>
            <Field label="Market" htmlFor="pricing-market-filter">
              <Select
                id="pricing-market-filter"
                value={marketCode}
                onChange={(event) => {
                  setPage(1);
                  setMarketCode(event.target.value);
                }}
              >
                <option value="">All</option>
                {MARKET_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div style={{ width: '180px' }}>
            <Field label="Currency" htmlFor="pricing-currency-filter">
              <Select
                id="pricing-currency-filter"
                value={currencyCode}
                onChange={(event) => {
                  setPage(1);
                  setCurrencyCode(event.target.value);
                }}
              >
                <option value="">All</option>
                {CURRENCIES.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.code}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div style={{ width: '160px' }}>
            <Field label="Activation" htmlFor="pricing-active-filter">
              <Select
                id="pricing-active-filter"
                value={isActive}
                onChange={(event) => {
                  setPage(1);
                  setIsActive(event.target.value as '' | 'true' | 'false');
                }}
              >
                <option value="">All</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </Field>
          </div>
        </div>

        {loading && !data ? (
          <LoadingState label="Loading price lists…" />
        ) : (
          <Table minWidth={920}>
            <thead>
              <tr>
                <Th>Price list</Th>
                <Th>Market</Th>
                <Th>Currency</Th>
                <Th>Validity</Th>
                <Th>Items</Th>
                <Th>Status</Th>
                <Th>Updated</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {!data || data.data.length === 0 ? (
                <TableEmpty colSpan={8} message="No price lists match these filters." />
              ) : (
                data.data.map((list) => (
                  <tr key={list.id}>
                    <Td>
                      <div style={{ fontWeight: 600, color: colors.ink }}>{list.name}</div>
                      <code style={{ fontSize: '0.74rem', color: colors.soft }}>{list.id}</code>
                    </Td>
                    <Td>
                      <Badge tone="info">{list.marketCode}</Badge>
                    </Td>
                    <Td>
                      {list.currency.code} · {list.currency.symbol}
                    </Td>
                    <Td>
                      <div style={{ fontSize: '0.8rem' }}>
                        {formatDate(list.validFrom)} →{' '}
                        {list.validTo ? formatDate(list.validTo) : 'Open'}
                      </div>
                    </Td>
                    <Td>{list.itemCount}</Td>
                    <Td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <Badge tone={list.isActive ? 'success' : 'neutral'}>
                          {list.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        <Badge tone={list.isCurrentlyValid ? 'info' : 'warning'}>
                          {list.isCurrentlyValid ? 'Valid now' : 'Outside window'}
                        </Badge>
                      </div>
                    </Td>
                    <Td>{formatDateTime(list.updatedAt)}</Td>
                    <Td style={{ textAlign: 'right' }}>
                      <Link
                        href={`/admin/pricing/${list.id}`}
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: colors.accent,
                          textDecoration: 'none',
                        }}
                      >
                        Manage
                      </Link>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        )}

        {data && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </Card>
    </div>
  );
}
