'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { MarketCode } from '@veyora/types';
import { isMockMode } from '@/lib/mock-mode';
import { getErrorMessage } from '@/lib/errors';
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  ErrorBanner,
  Field,
  FormActions,
  FormGrid,
  InfoBanner,
  LoadingState,
  PageHeader,
  SectionTitle,
  Select,
  SuccessBanner,
  TextArea,
  TextInput,
  colors,
} from '@/components/admin/ui';
import {
  DEFAULT_ADMIN_SETTINGS,
  loadAdminSettings,
  resetAdminSettings,
  saveAdminSettings,
  validStockThreshold,
  type AdminSettings,
} from '@/lib/admin-settings';

const MARKETS = Object.values(MarketCode);

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setSettings(loadAdminSettings());
    setLoaded(true);
  }, []);

  const updateStorefront = <K extends keyof AdminSettings['storefront']>(
    key: K,
    value: AdminSettings['storefront'][K],
  ) =>
    setSettings((current) => ({ ...current, storefront: { ...current.storefront, [key]: value } }));

  const updateNotifications = <K extends keyof AdminSettings['notifications']>(
    key: K,
    value: AdminSettings['notifications'][K],
  ) =>
    setSettings((current) => ({
      ...current,
      notifications: { ...current.notifications, [key]: value },
    }));

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!settings.storefront.storeName.trim()) {
      setError('Store name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.storefront.supportEmail.trim())) {
      setError('Enter a valid support email address.');
      return;
    }
    if (!validStockThreshold(settings.storefront.lowStockThreshold)) {
      setError('Low-stock threshold must be a whole number from 0 to 100,000.');
      return;
    }
    const storefront = {
      ...settings.storefront,
      storeName: settings.storefront.storeName.trim(),
      supportEmail: settings.storefront.supportEmail.trim(),
      supportPhone: settings.storefront.supportPhone.trim(),
      whatsappNumber: settings.storefront.whatsappNumber.trim(),
      announcementBar: settings.storefront.announcementBar.trim(),
    };
    const next = { ...settings, storefront, updatedAt: new Date().toISOString() };
    try {
      saveAdminSettings(next);
      setSettings(next);
      setSuccess('Settings saved for this browser.');
    } catch (error) {
      setError(getErrorMessage(error));
    }
  };

  const reset = () => {
    setError(null);
    setSuccess(null);
    try {
      setSettings(resetAdminSettings());
      setConfirmReset(false);
      setSuccess('Browser settings reset to defaults.');
    } catch (error) {
      setConfirmReset(false);
      setError(getErrorMessage(error));
    }
  };

  if (!isMockMode())
    return (
      <>
        <PageHeader title="Settings" />
        <InfoBanner>Store configuration requires a connected Veyora service.</InfoBanner>
      </>
    );
  if (!loaded) return <LoadingState label="Loading settings…" />;

  return (
    <form onSubmit={save}>
      <PageHeader
        eyebrow="Admin"
        title="Settings"
        description="Manage storefront preview and alert preferences for this browser."
        actions={<Badge tone="warning">Local only</Badge>}
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {success && <SuccessBanner>{success}</SuccessBanner>}

      <div style={{ display: 'grid', gap: '1rem' }}>
        <Card>
          <SectionTitle
            title="Storefront identity"
            description="Non-sensitive branding/contact values used by admin previews and local storefront testing."
          />
          <FormGrid>
            <Field label="Store name" htmlFor="settings-store-name" required>
              <TextInput
                id="settings-store-name"
                value={settings.storefront.storeName}
                onChange={(event) => updateStorefront('storeName', event.target.value)}
                disabled={!loaded}
                maxLength={80}
              />
            </Field>
            <Field label="Default market" htmlFor="settings-default-market">
              <Select
                id="settings-default-market"
                value={settings.storefront.defaultMarket}
                onChange={(event) => {
                  const market = MARKETS.find((code) => code === event.target.value);
                  if (market) updateStorefront('defaultMarket', market);
                }}
                disabled={!loaded}
              >
                {MARKETS.map((market) => (
                  <option key={market} value={market}>
                    {market}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Support email" htmlFor="settings-support-email" required>
              <TextInput
                id="settings-support-email"
                type="email"
                value={settings.storefront.supportEmail}
                onChange={(event) => updateStorefront('supportEmail', event.target.value)}
                disabled={!loaded}
                maxLength={120}
              />
            </Field>
            <Field label="Support phone" htmlFor="settings-support-phone">
              <TextInput
                id="settings-support-phone"
                value={settings.storefront.supportPhone}
                onChange={(event) => updateStorefront('supportPhone', event.target.value)}
                disabled={!loaded}
                maxLength={40}
              />
            </Field>
            <Field label="WhatsApp number" htmlFor="settings-whatsapp">
              <TextInput
                id="settings-whatsapp"
                value={settings.storefront.whatsappNumber}
                onChange={(event) => updateStorefront('whatsappNumber', event.target.value)}
                disabled={!loaded}
                maxLength={40}
              />
            </Field>
            <Field
              label="Default low-stock threshold"
              htmlFor="settings-low-stock"
              hint="Initial threshold for new variants."
            >
              <TextInput
                id="settings-low-stock"
                type="number"
                min={0}
                max={100000}
                step={1}
                value={
                  Number.isNaN(settings.storefront.lowStockThreshold)
                    ? ''
                    : settings.storefront.lowStockThreshold
                }
                onChange={(event) =>
                  updateStorefront('lowStockThreshold', event.target.valueAsNumber)
                }
                disabled={!loaded}
              />
            </Field>
          </FormGrid>
          <Field label="Announcement bar" htmlFor="settings-announcement">
            <TextArea
              id="settings-announcement"
              value={settings.storefront.announcementBar}
              onChange={(event) => updateStorefront('announcementBar', event.target.value)}
              disabled={!loaded}
              maxLength={180}
              rows={3}
            />
          </Field>
        </Card>

        <Card>
          <SectionTitle
            title="Notification preferences"
            description="Choose the operational alerts shown in the admin menu."
          />
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            <CheckboxField
              label="Order alerts"
              description="Show new order signals in admin workflows."
              checked={settings.notifications.orderAlerts}
              onChange={(checked) => updateNotifications('orderAlerts', checked)}
              disabled={!loaded}
            />
            <CheckboxField
              label="Low-stock alerts"
              description="Show variants that reach their alert threshold."
              checked={settings.notifications.lowStockAlerts}
              onChange={(checked) => updateNotifications('lowStockAlerts', checked)}
              disabled={!loaded}
            />
            <CheckboxField
              label="Invitation alerts"
              description="Show pending staff invitations."
              checked={settings.notifications.invitationAlerts}
              onChange={(checked) => updateNotifications('invitationAlerts', checked)}
              disabled={!loaded}
            />
            <CheckboxField
              label="Payment review alerts"
              description="Show orders awaiting payment."
              checked={settings.notifications.paymentReviewAlerts}
              onChange={(checked) => updateNotifications('paymentReviewAlerts', checked)}
              disabled={!loaded}
            />
          </div>
        </Card>

        <Card padding="1rem">
          <div style={{ fontSize: '0.82rem', color: colors.muted }}>
            {settings.updatedAt ? (
              <>
                Last saved{' '}
                <strong style={{ color: colors.ink }}>
                  {new Date(settings.updatedAt).toLocaleString()}
                </strong>
              </>
            ) : (
              'Default settings'
            )}
          </div>
        </Card>
      </div>

      <FormActions>
        <Button variant="secondary" onClick={() => setConfirmReset(true)}>
          Reset defaults
        </Button>
        <Button type="submit">Save local settings</Button>
      </FormActions>
      <ConfirmDialog
        open={confirmReset}
        title="Reset browser settings?"
        message="This restores the storefront and notification defaults for this browser."
        confirmLabel="Reset defaults"
        onCancel={() => setConfirmReset(false)}
        onConfirm={reset}
      />
    </form>
  );
}
