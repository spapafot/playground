import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { PrincipalsTable } from '../create/PrincipalsTable';
import { buildKeyPolicy, type DefaultKeyPolicy, type KeyPolicyChoices } from '../key-policy';
import { usePutKeyPolicy } from '../kms-queries';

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
  onAdd: (arns: string[]) => void;
  onDismiss: () => void;
}

function AddPrincipalsModal({
  role,
  existingArns,
  isSaving,
  onAdd,
  onDismiss,
}: AddPrincipalsModalProps) {
  const [selectedArns, setSelectedArns] = useState<string[]>([]);
  const text = ROLE_TEXT[role];
  const newArns = selectedArns.filter((arn) => !existingArns.includes(arn));

  return (
    <Modal
      visible
      size="large"
      header={`Add ${text.title.toLowerCase()}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={newArns.length === 0}
              loading={isSaving}
              onClick={() => onAdd(newArns)}
            >
              Add
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <PrincipalsTable
        title={text.title}
        description={text.description}
        helpUrl={text.helpUrl}
        helpAriaLabel={`Learn more about ${text.title.toLowerCase()}, opens in a new tab`}
        selectedArns={[...existingArns, ...selectedArns]}
        onChange={(arns) => setSelectedArns(arns.filter((arn) => !existingArns.includes(arn)))}
      />
    </Modal>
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
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

/**
 * The console's default view of a key policy the create wizard wrote (built without a capture).
 * Each change rewrites the policy at once, keeping its Id.
 */
export function DefaultKeyPolicyView({ keyId, policy, editable }: DefaultKeyPolicyViewProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putPolicy = usePutKeyPolicy(keyId);
  const [addingRole, setAddingRole] = useState<Role | null>(null);

  function save(changes: Partial<KeyPolicyChoices>, onSaved?: () => void): void {
    const choices: KeyPolicyChoices = { ...policy, ...changes };
    putPolicy.mutate(buildKeyPolicy(choices, policy.policyId), {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the key policy of ${keyId}.` });
        onSaved?.();
      },
      onError: (error) => reportError(error, 'Failed to update the key policy'),
    });
  }

  function remove(role: Role, arns: string[]): void {
    if (role === 'administrators') {
      save({ administratorArns: policy.administratorArns.filter((arn) => !arns.includes(arn)) });
    } else {
      save({ userArns: policy.userArns.filter((arn) => !arns.includes(arn)) });
    }
  }

  function add(role: Role, arns: string[]): void {
    const close = () => setAddingRole(null);
    if (role === 'administrators') {
      save({ administratorArns: [...policy.administratorArns, ...arns] }, close);
    } else {
      save({ userArns: [...policy.userArns, ...arns] }, close);
    }
  }

  return (
    <SpaceBetween size="l">
      <PrincipalList
        role="administrators"
        arns={policy.administratorArns}
        editable={editable}
        isSaving={putPolicy.isPending}
        onAdd={() => setAddingRole('administrators')}
        onRemove={(arns) => remove('administrators', arns)}
      />
      {policy.administratorArns.length > 0 && (
        <SpaceBetween size="xs">
          <Header variant="h3">Key deletion</Header>
          <Checkbox
            checked={policy.allowAdministratorsToDelete}
            disabled={!editable || putPolicy.isPending}
            onChange={({ detail }) => save({ allowAdministratorsToDelete: detail.checked })}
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
        onAdd={() => setAddingRole('users')}
        onRemove={(arns) => remove('users', arns)}
      />
      {addingRole && (
        <AddPrincipalsModal
          role={addingRole}
          existingArns={
            addingRole === 'administrators' ? policy.administratorArns : policy.userArns
          }
          isSaving={putPolicy.isPending}
          onAdd={(arns) => add(addingRole, arns)}
          onDismiss={() => setAddingRole(null)}
        />
      )}
    </SpaceBetween>
  );
}
