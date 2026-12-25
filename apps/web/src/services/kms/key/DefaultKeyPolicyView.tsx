import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError, isChangedSinceOpened } from '../../../api/client';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { PrincipalsTable } from '../create/PrincipalsTable';
import {
  buildKeyPolicy,
  type DefaultKeyPolicy,
  type KeyPolicyChoices,
  readDefaultKeyPolicy,
} from '../key-policy';
import { kmsQueryKeys, usePutKeyPolicy } from '../kms-queries';

const SAVE_FAILURE_HEADER = 'Failed to update the key policy';
const ADMINISTRATORS_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html#key-policy-default-allow-administrators';
const USERS_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html#key-policy-default-allow-users';
// arn:aws:iam::<account>:user/<path>/<name>
const IAM_PRINCIPAL_ARN = /^arn:aws:iam::\d{12}:(user|role)(\/.*\/|\/)([^/]+)$/;

interface PolicyPrincipal {
  arn: string;
  name: string;
  path: string;
  type: string;
}

/** The name, path and type the ARN holds, so principals IAM no longer has still show. */
function principalOfArn(arn: string): PolicyPrincipal {
  const match = IAM_PRINCIPAL_ARN.exec(arn);
  if (!match) return { arn, name: arn, path: '-', type: 'AWS account' };
  return {
    arn,
    name: match[3] ?? arn,
    path: match[2] ?? '/',
    type: match[1] === 'user' ? 'User' : 'Role',
  };
}

const PRINCIPAL_COLUMNS: TableProps.ColumnDefinition<PolicyPrincipal>[] = [
  { id: 'name', header: 'Name', cell: (principal) => principal.name, isRowHeader: true },
  { id: 'path', header: 'Path', cell: (principal) => principal.path },
  { id: 'type', header: 'Type', cell: (principal) => principal.type },
];

type Role = 'administrators' | 'users';

const ROLE_TEXT: Record<Role, { title: string; description: string; helpUrl: string }> = {
  administrators: {
    title: 'Key administrators',
    description: 'The IAM users and roles that can administer this key through the KMS API.',
    helpUrl: ADMINISTRATORS_HELP_URL,
  },
  users: {
    title: 'Key users',
    description: 'The IAM users and roles that can use this key in cryptographic operations.',
    helpUrl: USERS_HELP_URL,
  },
};

interface AddPrincipalsModalProps {
  role: Role;
  existingArns: readonly string[];
  isSaving: boolean;
  /** Why the last save failed. */
  error: ApiError | null;
  onAdd: (arns: string[]) => void;
  onDismiss: () => void;
}

function AddPrincipalsModal({
  role,
  existingArns,
  isSaving,
  error,
  onAdd,
  onDismiss,
}: AddPrincipalsModalProps) {
  const [selectedArns, setSelectedArns] = useState<string[]>([]);
  const text = ROLE_TEXT[role];
  const newArns = selectedArns.filter((arn) => !existingArns.includes(arn));

  return (
    <FormModal
      size="large"
      header={`Add ${text.title.toLowerCase()}`}
      saveLabel="Add"
      saveDisabled={newArns.length === 0}
      saving={isSaving}
      error={saveFailure(error, SAVE_FAILURE_HEADER)}
      onSave={() => onAdd(newArns)}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {isChangedSinceOpened(error) && (
          <ChangedElsewhereAlert setting="The key policy">
            Adding again puts your selection on top of the policy that is stored now.
          </ChangedElsewhereAlert>
        )}
        <PrincipalsTable
          title={text.title}
          description={text.description}
          helpUrl={text.helpUrl}
          helpAriaLabel={`Learn more about ${text.title.toLowerCase()}, opens in a new tab`}
          selectedArns={[...existingArns, ...selectedArns]}
          onChange={(arns) => setSelectedArns(arns.filter((arn) => !existingArns.includes(arn)))}
        />
      </SpaceBetween>
    </FormModal>
  );
}

interface PrincipalListProps {
  role: Role;
  arns: readonly string[];
  editable: boolean;
  isSaving: boolean;
  onAdd: () => void;
  onRemove: (arns: string[]) => void;
}

function PrincipalList({ role, arns, editable, isSaving, onAdd, onRemove }: PrincipalListProps) {
  const [selectedArns, setSelectedArns] = useState<string[]>([]);
  const text = ROLE_TEXT[role];
  const items = arns.map(principalOfArn);
  const selected = items.filter((principal) => selectedArns.includes(principal.arn));

  return (
    <Table
      items={items}
      columnDefinitions={PRINCIPAL_COLUMNS}
      variant="embedded"
      selectionType="multi"
      trackBy="arn"
      selectedItems={selected}
      onSelectionChange={({ detail }) =>
        setSelectedArns(detail.selectedItems.map((principal) => principal.arn))
      }
      ariaLabels={{
        selectionGroupLabel: text.title,
        allItemsSelectionLabel: () => `All ${text.title.toLowerCase()}`,
        itemSelectionLabel: (_selection, principal) => `Select ${principal.name}`,
        tableLabel: text.title,
      }}
      header={
        <Header
          variant="h3"
          counter={`(${items.length})`}
          description={text.description}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                ariaLabel={`Remove ${text.title.toLowerCase()}`}
                disabled={!editable || selected.length === 0}
                loading={isSaving}
                onClick={() => {
                  onRemove(selected.map((principal) => principal.arn));
                  setSelectedArns([]);
                }}
              >
                Remove
              </Button>
              <Button
                ariaLabel={`Add ${text.title.toLowerCase()}`}
                disabled={!editable}
                onClick={onAdd}
              >
                Add
              </Button>
            </SpaceBetween>
          }
        >
          {text.title}
        </Header>
      }
      empty={
        <EmptyState
          title={`No ${text.title.toLowerCase()}`}
          description={`The key policy names no ${text.title.toLowerCase()}.`}
        />
      }
    />
  );
}

interface DefaultKeyPolicyViewProps {
  keyId: string;
  policy: DefaultKeyPolicy;
  /** The stored text that `policy` was read from. */
  policyText: string;
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

/**
 * The console's default view of a key policy the create wizard wrote (built without a capture).
 * Each change rewrites the policy at once, keeping its Id.
 */
export function DefaultKeyPolicyView({
  keyId,
  policy,
  policyText,
  editable,
}: DefaultKeyPolicyViewProps) {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putPolicy = usePutKeyPolicy(keyId);
  const [addingRole, setAddingRole] = useState<Role | null>(null);

  /** False once the policy was edited away from the default: this view and its dialog are gone. */
  function isStillDefault(): boolean {
    const stored = queryClient.getQueryData<string>(kmsQueryKeys.policy(keyId));
    return stored !== undefined && readDefaultKeyPolicy(stored) !== null;
  }

  // Awaits the save itself, because the callbacks of mutate are lost when this view goes away
  async function save(
    changes: Partial<KeyPolicyChoices>,
    { fromDialog = false }: { fromDialog?: boolean } = {},
  ): Promise<void> {
    const choices: KeyPolicyChoices = { ...policy, ...changes };
    const newPolicy = buildKeyPolicy(choices, policy.policyId);
    try {
      await putPolicy.mutateAsync({ policy: newPolicy, loaded: policyText });
      notify({ type: 'success', content: `Updated the key policy of ${keyId}.` });
      if (fromDialog) setAddingRole(null);
    } catch (error) {
      if (fromDialog && isStillDefault()) return;
      if (isChangedSinceOpened(error)) {
        notify({
          type: 'error',
          header: 'The key policy changed since you opened this page',
          content:
            'Nothing was saved. This page now shows the current policy. Check it and try again.',
        });
      } else if (error instanceof ApiError) {
        reportError(error, SAVE_FAILURE_HEADER);
      }
    }
  }

  function openDialog(role: Role): void {
    putPolicy.reset();
    setAddingRole(role);
  }

  function remove(role: Role, arns: string[]): void {
    if (role === 'administrators') {
      void save({
        administratorArns: policy.administratorArns.filter((arn) => !arns.includes(arn)),
      });
    } else {
      void save({ userArns: policy.userArns.filter((arn) => !arns.includes(arn)) });
    }
  }

  function add(role: Role, arns: string[]): void {
    const changes =
      role === 'administrators'
        ? { administratorArns: [...policy.administratorArns, ...arns] }
        : { userArns: [...policy.userArns, ...arns] };
    void save(changes, { fromDialog: true });
  }

  return (
    <SpaceBetween size="l">
      <PrincipalList
        role="administrators"
        arns={policy.administratorArns}
        editable={editable}
        isSaving={putPolicy.isPending}
        onAdd={() => openDialog('administrators')}
        onRemove={(arns) => remove('administrators', arns)}
      />
      {policy.administratorArns.length > 0 && (
        <SpaceBetween size="xs">
          <Header variant="h3">Key deletion</Header>
          <Checkbox
            checked={policy.allowAdministratorsToDelete}
            disabled={!editable}
            // A checkbox that is disabled for the time of a save loses the keyboard focus
            readOnly={putPolicy.isPending}
            onChange={({ detail }) => void save({ allowAdministratorsToDelete: detail.checked })}
          >
            Allow key administrators to delete this key.
          </Checkbox>
        </SpaceBetween>
      )}
      <PrincipalList
        role="users"
        arns={policy.userArns}
        editable={editable}
        isSaving={putPolicy.isPending}
        onAdd={() => openDialog('users')}
        onRemove={(arns) => remove('users', arns)}
      />
      {addingRole && (
        <AddPrincipalsModal
          role={addingRole}
          existingArns={
            addingRole === 'administrators' ? policy.administratorArns : policy.userArns
          }
          isSaving={putPolicy.isPending}
          error={putPolicy.error}
          onAdd={(arns) => add(addingRole, arns)}
          onDismiss={() => setAddingRole(null)}
        />
      )}
    </SpaceBetween>
  );
}
