import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { DEFAULT_ACCOUNT_ID } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  useAccountAlias,
  useDeleteAccountAlias,
  useSetAccountAlias,
} from '../account-settings/account-settings-queries';

const MIN_ALIAS_LENGTH = 3;
const MAX_ALIAS_LENGTH = 63;
const ALIAS_RULES = `Use ${MIN_ALIAS_LENGTH} to ${MAX_ALIAS_LENGTH} lowercase letters, numbers and hyphens.`;

/** A plain message for an alias IAM would refuse, or undefined. */
export function validateAccountAlias(alias: string): string | undefined {
  if (!alias.trim()) return 'Enter an alias.';
  if (alias.length < MIN_ALIAS_LENGTH || alias.length > MAX_ALIAS_LENGTH) {
    return `The alias must be ${MIN_ALIAS_LENGTH} to ${MAX_ALIAS_LENGTH} characters long.`;
  }
  if (!/^[a-z0-9-]+$/.test(alias)) return 'Use only lowercase letters, numbers and hyphens.';
  if (alias.startsWith('-') || alias.endsWith('-')) {
    return 'The alias cannot start or end with a hyphen.';
  }
  if (alias.includes('--')) return 'The alias cannot hold two hyphens in a row.';
  return undefined;
}

function EditAliasModal({ alias, onDismiss }: { alias: string | null; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setAlias = useSetAccountAlias();
  const [value, setValue] = useState(alias ?? '');
  const [showError, setShowError] = useState(false);
  const errorText = showError ? validateAccountAlias(value) : undefined;
  const verb = alias ? 'Edit' : 'Create';

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    if (validateAccountAlias(value)) {
      setShowError(true);
      return;
    }
    setAlias.mutate(value, {
      onSuccess: () => {
        notify({ type: 'success', content: `Account alias ${value} saved.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to save the account alias'),
    });
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header={`${verb} alias for AWS account ${DEFAULT_ACCOUNT_ID}`}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setAlias.isPending} onClick={() => submit()}>
              {alias ? 'Save changes' : 'Create alias'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit}>
        <FormField label="Preferred alias" constraintText={ALIAS_RULES} errorText={errorText}>
          <Input value={value} onChange={({ detail }) => setValue(detail.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

function DeleteAliasModal({ alias, onDismiss }: { alias: string; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteAlias = useDeleteAccountAlias();

  function confirm(): void {
    deleteAlias.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Account alias ${alias} deleted.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to delete the account alias'),
    });
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Delete account alias?"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deleteAlias.isPending} onClick={confirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      The alias {alias} is removed from AWS account {DEFAULT_ACCOUNT_ID}.
    </Modal>
  );
}

/** "Account Alias" on the dashboard: the alias with Edit and Delete, or Create. */
export function AccountAliasValue() {
  const { data: alias, error, isPending } = useAccountAlias();
  const [isEditing, setIsEditing] = useState(false);
  // Kept apart from the alias, which is refreshed to none before the dialog reports success
  const [deletingAlias, setDeletingAlias] = useState<string | null>(null);
  if (isPending) return <Box color="text-status-inactive">Loading</Box>;
  if (error) return <Box color="text-status-error">{error.message}</Box>;
  return (
    <>
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        {alias && <span>{alias}</span>}
        <Button
          variant="inline-link"
          ariaLabel={alias ? 'Edit account alias' : 'Create account alias'}
          onClick={() => setIsEditing(true)}
        >
          {alias ? 'Edit' : 'Create'}
        </Button>
        {alias && (
          <Button
            variant="inline-link"
            ariaLabel="Delete account alias"
            onClick={() => setDeletingAlias(alias)}
          >
            Delete
          </Button>
        )}
      </SpaceBetween>
      {isEditing && <EditAliasModal alias={alias} onDismiss={() => setIsEditing(false)} />}
      {deletingAlias && (
        <DeleteAliasModal alias={deletingAlias} onDismiss={() => setDeletingAlias(null)} />
      )}
    </>
  );
}
