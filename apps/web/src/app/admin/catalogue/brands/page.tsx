'use client';

import { isMockMode } from '@/lib/mock-mode';

import { useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  ErrorBanner,
  InfoBanner,
  Field,
  IconButton,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  Pagination,
  SuccessBanner,
  Table,
  TableEmpty,
  Td,
  TextArea,
  TextInput,
  Th,
  colors,
} from '@/components/admin/ui';
import { MediaImage } from '@/components/admin/media-image';
import { isCatalogueImageUrl } from '@/lib/catalogue-utils';
import { getErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import {
  createBrand,
  deactivateBrand,
  getBrands,
  updateBrand,
  type Brand,
} from '@/lib/services/catalogue.service';
import { useAsyncData } from '@/lib/use-async-data';

const PAGE_SIZE = 10;

export default function BrandsPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [details, setDetails] = useState<Brand | null>(null);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Brand | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useAsyncData(
    () =>
      getBrands({
        page,
        limit: PAGE_SIZE,
        search,
        isActive: status ? status === 'active' : undefined,
      }),
    [page, search, status],
  );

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

  const deactivate = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await deactivateBrand(confirmTarget.id);
      setSuccess(`“${confirmTarget.name}” was deactivated.`);
      setConfirmTarget(null);
      reload();
    } catch (deactivateError) {
      setActionError(getErrorMessage(deactivateError));
    } finally {
      setBusy(false);
    }
  };

  const activate = async (brand: Brand) => {
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await updateBrand(brand.id, { isActive: true });
      setSuccess(`“${brand.name}” was activated.`);
      reload();
    } catch (activateError) {
      setActionError(getErrorMessage(activateError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="Brands"
        description="Brand records stay available to admin product responses after deactivation; their products are excluded from public catalogue reads."
        actions={
          isMockMode() && (
            <Button
              onClick={() => {
                setCreating(true);
                setEditing(null);
              }}
            >
              New brand
            </Button>
          )
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {!isMockMode() && (
        <InfoBanner>Brand changes are available in development preview.</InfoBanner>
      )}
      {actionError && <ErrorBanner>{actionError}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      <Card padding="1rem">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(searchInput.trim());
          }}
          style={{
            display: 'flex',
            gap: '0.5rem',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            marginBottom: '0.5rem',
          }}
        >
          <div style={{ flex: '1 1 260px', maxWidth: '360px' }}>
            <Field label="Search brands" htmlFor="brand-search">
              <TextInput
                id="brand-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name or slug"
              />
            </Field>
          </div>
          <Button type="submit" variant="secondary" style={{ marginBottom: '0.9rem' }}>
            Search
          </Button>
        </form>

        <div style={{ maxWidth: '220px' }}>
          <Field label="Status" htmlFor="brand-status">
            <Select
              id="brand-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
        {loading && !data ? (
          <LoadingState label="Loading brands…" />
        ) : (
          <Table label="Brands" minWidth={780}>
            <thead>
              <tr>
                <Th>Brand</Th>
                <Th>Slug</Th>
                <Th>Status</Th>
                <Th>Updated</Th>
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {!data || data.data.length === 0 ? (
                <TableEmpty colSpan={5} message="No brands found." />
              ) : (
                data.data.map((brand) => (
                  <tr key={brand.id}>
                    <Td>
                      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                        <div
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '6px',
                            background: colors.subtle,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: colors.muted,
                            overflow: 'hidden',
                          }}
                        >
                          {brand.logoUrl ? (
                            <img
                              src={brand.logoUrl}
                              alt=""
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            brand.name.charAt(0)
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: colors.ink }}>{brand.name}</div>
                          {brand.description && (
                            <div
                              style={{
                                fontSize: '0.78rem',
                                color: colors.soft,
                                maxWidth: '320px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {brand.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <code style={{ fontSize: '0.78rem', color: colors.muted }}>{brand.slug}</code>
                    </Td>
                    <Td>
                      <Badge tone={brand.isActive ? 'success' : 'neutral'}>
                        {brand.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </Td>
                    <Td>{formatDateTime(brand.updatedAt)}</Td>
                    <Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <IconButton
                        icon="open"
                        label={'Details for ' + brand.name}
                        onClick={() => setDetails(brand)}
                      />
                      {isMockMode() && (
                        <>
                          <IconButton
                            icon="edit"
                            label={'Edit ' + brand.name}
                            onClick={() => {
                              setEditing(brand);
                              setCreating(false);
                            }}
                          />
                          {brand.isActive ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => setConfirmTarget(brand)}
                              style={{ color: '#c53030' }}
                            >
                              Deactivate
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void activate(brand)}
                            >
                              Activate
                            </Button>
                          )}
                        </>
                      )}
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
            pageSize={data.limit}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </Card>

      {details && (
        <Modal open title={details.name} onClose={() => setDetails(null)}>
          <MediaImage
            key={details.logoUrl}
            src={details.logoUrl}
            alt={details.name + ' logo'}
            style={{ width: '150px', height: '125px' }}
          />
          <p>{details.description || 'No description provided.'}</p>
          <dl>
            <dt>Slug</dt>
            <dd>{details.slug}</dd>
            <dt>Status</dt>
            <dd>{details.isActive ? 'Active' : 'Inactive'}</dd>
            <dt>Updated</dt>
            <dd>{formatDateTime(details.updatedAt)}</dd>
          </dl>
        </Modal>
      )}
      {(creating || editing) && (
        <BrandFormModal
          key={editing?.id ?? 'new'}
          open
          brand={editing}
          onClose={closeForm}
          onSaved={onSaved}
        />
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Deactivate brand"
        message={
          confirmTarget
            ? `Deactivate “${confirmTarget.name}”? Its products will be excluded from public catalogue reads.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={() => void deactivate()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

function BrandFormModal({
  open,
  brand,
  onClose,
  onSaved,
}: {
  open: boolean;
  brand: Brand | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(brand?.name ?? '');
  const [slug, setSlug] = useState(brand?.slug ?? '');
  const [description, setDescription] = useState(brand?.description ?? '');
  const [logoUrl, setLogoUrl] = useState(brand?.logoUrl ?? '');
  const [isActive, setIsActive] = useState(brand?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Brand name is required.');
      return;
    }
    if (logoUrl.trim() && !isCatalogueImageUrl(logoUrl.trim())) {
      setError('Enter an HTTP(S) logo URL or a bundled image path.');
      return;
    }
    setBusy(true);
    try {
      const body = {
        name: trimmedName,
        slug: slug.trim() || undefined,
        description: description.trim() || null,
        logoUrl: logoUrl.trim() || null,
        isActive,
      };
      if (brand) {
        await updateBrand(brand.id, body);
        onSaved(`“${trimmedName}” was updated.`);
      } else {
        await createBrand(body);
        onSaved(`“${trimmedName}” was created.`);
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={brand ? 'Edit brand' : 'New brand'}
      description="Slugs are unique and lowercase kebab-case. Leave blank to generate one."
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="brand-form" disabled={busy}>
            {busy ? 'Saving…' : brand ? 'Save changes' : 'Create brand'}
          </Button>
        </>
      }
    >
      <form id="brand-form" onSubmit={onSubmit}>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Field label="Name" htmlFor="brand-name" required>
          <TextInput
            id="brand-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
          />
        </Field>
        <Field label="Slug" htmlFor="brand-slug" hint="Optional; generated from the name.">
          <TextInput
            id="brand-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            maxLength={150}
          />
        </Field>
        <Field label="Description" htmlFor="brand-description">
          <TextArea
            id="brand-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={2000}
            rows={3}
          />
        </Field>
        <Field label="Logo URL" htmlFor="brand-logo">
          <TextInput
            id="brand-logo"
            value={logoUrl}
            onChange={(event) => setLogoUrl(event.target.value)}
            maxLength={500}
            placeholder="https://…"
          />
        </Field>
        <CheckboxField label="Active" checked={isActive} onChange={setIsActive} />
      </form>
    </Modal>
  );
}
