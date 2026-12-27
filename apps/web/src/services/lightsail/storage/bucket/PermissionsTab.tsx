import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { reapplyFields } from '../../../../utils/edited-form';
import { InstanceSelect } from '../../components/InstanceSelect';
import { useStoredForm } from '../../components/use-stored-form';
import { lightsailPaths } from '../../lightsail-paths';
import { useSetResourceAccess, useUpdateBucket } from '../storage-queries';
import type {
  BucketAccessRules,
  BucketDetail,
  BucketResourceAccess,
  BucketSummary,
} from '../storage-types';
import { AccessKeysSection } from './AccessKeysSection';
import { CorsSection } from './CorsSection';

const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const MAX_READONLY_ACCOUNTS = 10;
// The emulator grants bucket access only to an instance that is running or stopped
const ACCESS_STATES = new Set(['running', 'stopped']);

/** The switch for single objects belongs to a private bucket, so both rules go together. */
function reapplyAccessRules(
  opened: BucketAccessRules,
  current: BucketAccessRules,
  reopened: BucketAccessRules,
): BucketAccessRules {
  return reapplyFields(opened, current, reopened, [['getObject', 'allowPublicOverrides']]);
}

function accessRulesText({ getObject, allowPublicOverrides }: BucketAccessRules): string {
  if (getObject === 'public') return 'all objects are public (read-only)';
  return allowPublicOverrides
    ? 'all objects are private, and individual objects can be made public'
    : 'all objects are private';
}

function BucketAccessSection({ bucket }: { bucket: BucketSummary }) {
  const form = useStoredForm(bucket.accessRules, reapplyAccessRules);
  const { values: draft, change, isChanged } = form;
  const updateBucket = useUpdateBucket();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function save(): void {
    updateBucket.mutate(
      {
        name: bucket.name,
        changes: { accessRules: form.changes, loaded: { accessRules: form.opened } },
      },
      {
        onSuccess: () => {
          form.markSaved(draft);
          notify({ type: 'success', content: `Saved the access permissions of ${bucket.name}.` });
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) {
            reportError(error, `Failed to save the access of ${bucket.name}`);
          }
        },
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Choose who can read the objects in this bucket without credentials."
          actions={
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!isChanged}
                loading={updateBucket.isPending}
                onClick={save}
              >
                Save
              </Button>
            </DoubleClickGuard>
          }
        >
          Bucket access permissions
        </Header>
      }
    >
      <SpaceBetween size="m">
        <RadioGroup
          ariaLabel="Bucket access"
          value={draft.getObject}
          onChange={({ detail }) =>
            change(
              detail.value === 'public'
                ? // Overrides only apply to a private bucket
                  { getObject: 'public', allowPublicOverrides: false }
                : { getObject: 'private' },
            )
          }
          items={[
            {
              value: 'private',
              label: 'All objects are private',
              description:
                'Objects can be read only with an access key or by instances that have access to the bucket.',
            },
            {
              value: 'public',
              label: 'All objects are public (read-only)',
              description: 'Anyone can read the objects with their URL.',
            },
          ]}
        />
        {draft.getObject === 'private' && (
          <FormField label="Individual object access">
            <Checkbox
              checked={draft.allowPublicOverrides}
              onChange={({ detail }) => change({ allowPublicOverrides: detail.checked })}
              description="Lets you make individual objects public (read-only) while the bucket stays private."
            >
              Allow individual objects to be made public
            </Checkbox>
          </FormField>
        )}
        {form.hasConflict && (
          <ChangedElsewhereAlert setting="The bucket access">
            {`Saving again replaces what is stored now: ${accessRulesText(bucket.accessRules)}.`}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </Container>
  );
}

function ResourceAccessSection({ bucket }: { bucket: BucketSummary }) {
  const [instanceName, setInstanceName] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const setResourceAccess = useSetResourceAccess(bucket.name);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const granted = bucket.resourcesReceivingAccess;
  const selected = granted.find((resource) => resource.name === selectedName);

  function grant(): void {
    if (!instanceName) return;
    setResourceAccess.mutate(
      { resourceName: instanceName, access: 'allow' },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Gave ${instanceName} access to ${bucket.name}.` });
          setInstanceName(null);
        },
        onError: (error) => reportError(error, `Failed to give ${instanceName} access`),
      },
    );
  }

  function revoke(): void {
    if (!selected) return;
    setResourceAccess.mutate(
      { resourceName: selected.name, access: 'deny' },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Removed the access of ${selected.name}.` });
          setSelectedName(null);
        },
        onError: (error) => reportError(error, `Failed to remove the access of ${selected.name}`),
      },
    );
  }

  return (
    <Table<BucketResourceAccess>
      items={granted}
      trackBy="name"
      selectionType="single"
      selectedItems={selected ? [selected] : []}
      onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
      variant="container"
      ariaLabels={{
        selectionGroupLabel: 'Instance selection',
        itemSelectionLabel: (_selection, resource) => `Select ${resource.name}`,
        tableLabel: 'Resource access',
      }}
      header={
        <SpaceBetween size="m">
          <Header
            variant="h2"
            counter={`(${granted.length})`}
            description="Instances with access can read and write the bucket's objects without an access key."
            actions={
              <DoubleClickGuard>
                <Button
                  disabled={!selected}
                  loading={setResourceAccess.isPending && selected !== undefined}
                  onClick={revoke}
                >
                  Remove access
                </Button>
              </DoubleClickGuard>
            }
          >
            Resource access
          </Header>
          <SpaceBetween direction="horizontal" size="xs" alignItems="end">
            <FormField
              label="Instance"
              description="Instances that are running or stopped can be given access."
            >
              <InstanceSelect
                value={instanceName}
                onChange={setInstanceName}
                ariaLabel="Instance to give access"
                filter={(instance) =>
                  ACCESS_STATES.has(instance.state) &&
                  !granted.some((resource) => resource.name === instance.name)
                }
              />
            </FormField>
            <DoubleClickGuard>
              <Button
                disabled={!instanceName}
                loading={setResourceAccess.isPending && selected === undefined}
                onClick={grant}
              >
                Give access
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </SpaceBetween>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Instance',
          isRowHeader: true,
          cell: (resource) => (
            <RouterLink href={lightsailPaths.instance(resource.name)}>{resource.name}</RouterLink>
          ),
        },
        { id: 'type', header: 'Type', cell: (resource) => resource.resourceType ?? 'Instance' },
      ]}
      empty={
        <EmptyState
          title="No instances have access"
          description="Give an instance access to let it use the bucket."
        />
      }
    />
  );
}

function accountIdError(accountId: string, accounts: readonly string[]): string | null {
  if (!ACCOUNT_ID_PATTERN.test(accountId)) return 'An AWS account ID is 12 digits.';
  if (accounts.includes(accountId)) return 'This account already has access.';
  if (accounts.length >= MAX_READONLY_ACCOUNTS) return 'You can add up to 10 accounts.';
  return null;
}

function CrossAccountSection({ bucket }: { bucket: BucketSummary }) {
  const [accountId, setAccountId] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const updateBucket = useUpdateBucket();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const accounts = bucket.readonlyAccessAccounts;
  const trimmed = accountId.trim();
  const error = isSubmitted ? accountIdError(trimmed, accounts) : null;

  function save(readonlyAccessAccounts: string[], message: string, onDone: () => void): void {
    updateBucket.mutate(
      {
        name: bucket.name,
        changes: { readonlyAccessAccounts, loaded: { readonlyAccessAccounts: accounts } },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: message });
          onDone();
        },
        onError: (failure) => reportError(failure, 'Failed to save the cross-account access'),
      },
    );
  }

  function add(): void {
    setSubmitted(true);
    if (accountIdError(trimmed, accounts)) return;
    save([...accounts, trimmed], `Gave the account ${trimmed} read-only access.`, () => {
      setAccountId('');
      setSubmitted(false);
    });
  }

  function remove(): void {
    if (!selectedId) return;
    save(
      accounts.filter((account) => account !== selectedId),
      `Removed the access of the account ${selectedId}.`,
      () => setSelectedId(null),
    );
  }

  const rows = accounts.map((account) => ({ accountId: account }));
  const selected = rows.find((row) => row.accountId === selectedId);

  return (
    <Table
      items={rows}
      trackBy="accountId"
      selectionType="single"
      selectedItems={selected ? [selected] : []}
      onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.accountId ?? null)}
      variant="container"
      ariaLabels={{
        selectionGroupLabel: 'Account selection',
        itemSelectionLabel: (_selection, row) => `Select ${row.accountId}`,
        tableLabel: 'Cross-account access',
      }}
      header={
        <SpaceBetween size="m">
          <Header
            variant="h2"
            counter={`(${accounts.length})`}
            description="Other AWS accounts that can read every object in the bucket."
            actions={
              <DoubleClickGuard>
                <Button
                  disabled={!selected}
                  loading={updateBucket.isPending && selected !== undefined}
                  onClick={remove}
                >
                  Remove
                </Button>
              </DoubleClickGuard>
            }
          >
            Cross-account access
          </Header>
          <SpaceBetween direction="horizontal" size="xs" alignItems="end">
            <FormField label="AWS account ID" errorText={error}>
              <Input
                value={accountId}
                placeholder="111122223333"
                inputMode="numeric"
                onChange={({ detail }) => setAccountId(detail.value)}
              />
            </FormField>
            <DoubleClickGuard>
              <Button loading={updateBucket.isPending && selected === undefined} onClick={add}>
                Add account
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </SpaceBetween>
      }
      columnDefinitions={[
        { id: 'accountId', header: 'Account ID', isRowHeader: true, cell: (row) => row.accountId },
      ]}
      empty={
        <EmptyState title="No accounts" description="No other account can read this bucket." />
      }
    />
  );
}

/**
 * Permissions (built without a capture): bucket access, instances with access, access keys,
 * cross-account read-only access and CORS.
 */
export function PermissionsTab({ bucket }: { bucket: BucketDetail }) {
  return (
    <SpaceBetween size="l">
      <BucketAccessSection bucket={bucket} />
      <ResourceAccessSection bucket={bucket} />
      <AccessKeysSection bucketName={bucket.name} />
      <CrossAccountSection bucket={bucket} />
      <CorsSection bucket={bucket} />
    </SpaceBetween>
  );
}
