'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  CheckboxField,
  ErrorBanner,
  Field,
  FormActions,
  InfoBanner,
  LinkButton,
  LoadingState,
  PageHeader,
  SectionTitle,
  TextInput,
} from '@/components/admin/ui';
import { getErrorMessage } from '@/lib/errors';
import { createInvitation, getStaffRoles, type StaffRole } from '@/lib/services/staff.service';
import { useAsyncData } from '@/lib/use-async-data';

export default function NewInvitationPage() {
  const router = useRouter();
  const { data, loading, error } = useAsyncData<StaffRole[]>(() => getStaffRoles(), []);

  const [email, setEmail] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [expiresInHours, setExpiresInHours] = useState('72');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const toggleRole = (roleId: string, checked: boolean) => {
    setRoleIds((current) =>
      checked ? [...current, roleId] : current.filter((value) => value !== roleId),
    );
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (roleIds.length === 0) {
      setFormError('Select at least one staff role.');
      return;
    }
    const hours = Number(expiresInHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
      setFormError('Expiry must be a whole number of hours between 1 and 168.');
      return;
    }

    setBusy(true);
    try {
      const invitation = await createInvitation({
        email: email.trim().toLowerCase(),
        roleIds,
        expiresInHours: hours,
      });
      router.push(`/admin/staff/invitations/${invitation.id}`);
    } catch (submitError) {
      setFormError(getErrorMessage(submitError));
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Staff / Invitations"
        title="New staff invitation"
        description="Create a development invitation and review the assigned roles, expiry, and delivery status."
      />
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {formError && <ErrorBanner>{formError}</ErrorBanner>}

      {loading && !data ? (
        <LoadingState label="Loading staff roles…" />
      ) : (
        <form onSubmit={onSubmit}>
          <InfoBanner>
            Development mode simulates email delivery. One pending-or-expired unrevoked invitation
            is allowed per email. If an expired invitation exists, revoke it before creating a
            replacement.
          </InfoBanner>
          <Card>
            <SectionTitle
              title="Invitee"
              description="The email is normalised and cannot be changed at acceptance."
            />
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0 1rem' }}>
              <Field label="Email" htmlFor="invitation-email" required>
                <TextInput
                  id="invitation-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={255}
                  placeholder="newstaff@veyora.pk"
                />
              </Field>
              <Field
                label="Expires in (hours)"
                htmlFor="invitation-expiry"
                hint="1–168; defaults to 72."
              >
                <TextInput
                  id="invitation-expiry"
                  type="number"
                  min={1}
                  max={168}
                  step={1}
                  value={expiresInHours}
                  onChange={(event) => setExpiresInHours(event.target.value)}
                />
              </Field>
            </div>

            <SectionTitle
              title="Staff roles"
              description="Only the eight allowlisted staff roles are assignable. Customer and guest are excluded."
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: '0.5rem',
              }}
            >
              {(data ?? []).map((role) => (
                <CheckboxField
                  key={role.id}
                  label={role.name}
                  description={role.description}
                  checked={roleIds.includes(role.id)}
                  onChange={(checked) => toggleRole(role.id, checked)}
                  disabled={busy}
                />
              ))}
            </div>
          </Card>

          <FormActions>
            <LinkButton href="/admin/staff/invitations" variant="secondary">
              Cancel
            </LinkButton>
            <Button type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Create and send invitation'}
            </Button>
          </FormActions>
        </form>
      )}
    </div>
  );
}
