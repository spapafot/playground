import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ChangedPolicyAlert } from '../ChangedPolicyAlert';
import { indentJson } from '../ecr-format';
import { policyTextError } from '../policy-text';
import { PolicyEditorModal } from '../PolicyEditorModal';
import { useLoadedState } from '../use-loaded-state';
import { policyStatementsOf, type PolicyStatement } from './policy-statements';
import { registryKeys, useRegistryPolicy, useSaveRegistryPolicy } from './registry-queries';

// A delete holds the policy it was opened with, so that it is refused when another one is stored
type OpenModal = { kind: 'edit' } | { kind: 'delete'; policy: string } | null;

/** A policy to start from when the registry has none: another account may replicate to it. */
const STARTER_POLICY = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'AllowReplication',
        Effect: 'Allow',
        Principal: { AWS: 'arn:aws:iam::111122223333:root' },
        Action: ['ecr:CreateRepository', 'ecr:ReplicateImage'],
        Resource: ['arn:aws:ecr:us-east-1:000000000000:repository/*'],
      },
    ],
  },
  null,
  2,
);

function TextLines({ texts }: { texts: readonly string[] }) {
  if (texts.length === 0) return EMPTY_VALUE;
  return texts.map((text) => <div key={text}>{text}</div>);
}

function StatementsTable({ statements }: { statements: PolicyStatement[] }) {
  return (
    <Table<PolicyStatement>
      variant="container"
      items={statements}
      wrapLines
      resizableColumns
      ariaLabels={{ tableLabel: 'Policy statements' }}
      header={
        <Header variant="h2" counter={`(${statements.length})`}>
          Policy statements
        </Header>
      }
      columnDefinitions={[
        {
          id: 'sid',
          header: 'Statement ID',
          cell: ({ sid }) => sid ?? EMPTY_VALUE,
          isRowHeader: true,
        },
        { id: 'effect', header: 'Effect', cell: ({ effect }) => effect || EMPTY_VALUE },
        {
          id: 'principals',
          header: 'Principals',
          cell: ({ principals }) => <TextLines texts={principals} />,
        },
        {
          id: 'actions',
          header: 'Actions',
          cell: ({ actions }) => <TextLines texts={actions} />,
        },
        {
          id: 'resources',
          header: 'Resources',
          cell: ({ resources }) => <TextLines texts={resources} />,
        },
      ]}
    />
  );
}

function EditRegistryPolicyModal({
  policy,
  onDismiss,
}: {
  policy: string | null;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePolicy = useSaveRegistryPolicy();
  const { state: loaded, hasChanged, reloadAfter } = useLoadedState(registryKeys.policy, policy);

  function save(text: string): void {
    const input = { policy: text, loaded };
    savePolicy.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully updated the registry policy.' });
        onDismiss();
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save registry policy');
      },
    });
  }

  return (
    <PolicyEditorModal
      title="Edit policy JSON"
      editorLabel="Registry policy"
      initialText={policy ? indentJson(policy) : STARTER_POLICY}
      isSaving={savePolicy.isPending}
      validate={policyTextError}
      onSave={save}
      onDismiss={onDismiss}
      notice={
        hasChanged && <ChangedPolicyAlert policyName="registry policy" storedPolicy={loaded} />
      }
    />
  );
}

/** The registry's permissions, built without a capture. */
export function RegistryPermissionsPage() {
  const { data: policy, error, refetch } = useRegistryPolicy();
  const deletePolicy = useSaveRegistryPolicy();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const closeModal = () => setOpenModal(null);

  function renderPolicy() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="registry policy"
          onRetry={() => void refetch()}
        />
      );
    }
    if (policy === undefined) return <LoadingState text="Loading registry policy" />;
    if (policy === null) {
      return (
        <Container>
          <EmptyState
            title="No registry policy"
            description="Only this account can use the registry."
            action={
              <Button onClick={() => setOpenModal({ kind: 'edit' })}>Edit policy JSON</Button>
            }
          />
        </Container>
      );
    }
    return (
      <SpaceBetween size="l">
        <StatementsTable statements={policyStatementsOf(policy)} />
        <Container header={<Header variant="h2">Policy JSON</Header>}>
          <JsonBlock text={indentJson(policy)} label="Registry policy" showCopyButton />
        </Container>
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A registry policy lets other accounts replicate images to this registry or use its pull through cache."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!policy}
                onClick={() => policy && setOpenModal({ kind: 'delete', policy })}
              >
                Delete policy
              </Button>
              <Button
                disabled={policy === undefined}
                onClick={() => setOpenModal({ kind: 'edit' })}
              >
                Edit policy JSON
              </Button>
            </SpaceBetween>
          }
        >
          Permissions
        </Header>
      }
    >
      {renderPolicy()}
      {openModal?.kind === 'edit' && (
        <EditRegistryPolicyModal policy={policy ?? null} onDismiss={closeModal} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="policy"
          name="of this registry"
          deletion={deletePolicy}
          variables={{ policy: null, loaded: openModal.policy }}
          onDismiss={closeModal}
        >
          Other accounts lose the access it gives them.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
