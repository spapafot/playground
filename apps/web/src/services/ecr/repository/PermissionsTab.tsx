import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { indentJson } from '../../../utils/json';
import { usePolicy, useSavePolicy } from '../ecr-queries';
import { EditPolicyModal } from './EditPolicyModal';

// A delete holds the policy it was opened with, so that it is refused when another one is stored
type OpenModal = { kind: 'edit' } | { kind: 'delete'; policy: string } | null;

function DeletePolicyModal({
  repositoryName,
  policy,
  onDismiss,
}: {
  repositoryName: string;
  policy: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePolicy = useSavePolicy(repositoryName);

  function confirm(): void {
    const input = { policy: null, loaded: policy };
    savePolicy.mutate(input, {
      onSuccess: () =>
        notify({ type: 'success', content: `Deleted the policy of ${repositoryName}.` }),
      onError: (error) => reportError(error, 'Failed to delete policy'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Delete policy?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={savePolicy.isPending} onClick={confirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      The repository policy of <b>{repositoryName}</b> is deleted. You can&apos;t undo this action.
    </Modal>
  );
}

/** The repository's Permissions tab, built without a capture: its repository policy. */
export function PermissionsTab({ repositoryName }: { repositoryName: string }) {
  const { data: policy, error, isPending, refetch } = usePolicy(repositoryName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
      );
    }
    if (isPending) return <LoadingState text="Loading policy" />;
    if (!policy) {
      return (
        <EmptyState
          title="No policy"
          description="This repository has no repository policy."
          action={<Button onClick={() => setOpenModal({ kind: 'edit' })}>Edit policy JSON</Button>}
        />
      );
    }
    return <JsonBlock text={indentJson(policy)} label="Repository policy" showCopyButton />;
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="A repository policy controls who can push and pull images in this repository."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!policy}
                  onClick={() => policy && setOpenModal({ kind: 'delete', policy })}
                >
                  Delete policy
                </Button>
                <Button disabled={isPending} onClick={() => setOpenModal({ kind: 'edit' })}>
                  Edit policy JSON
                </Button>
              </SpaceBetween>
            }
          >
            Permissions
          </Header>
        }
      >
        {renderContent()}
      </Container>
      {openModal?.kind === 'edit' && (
        <EditPolicyModal
          repositoryName={repositoryName}
          policy={policy ?? null}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeletePolicyModal
          repositoryName={repositoryName}
          policy={openModal.policy}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
