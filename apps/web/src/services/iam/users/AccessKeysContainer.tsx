import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useAccessKeys, useDeleteAccessKey, useUpdateAccessKeyStatus } from '../iam-queries';
import type { AccessKeyDetail } from '../iam-types';

/** IAM allows two access keys per user, active or inactive. */
export const MAX_ACCESS_KEYS = 2;
const KEY_COLUMNS = 3;
const ACCESS_KEYS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_access-keys.html';
const ACCESS_KEYS_DESCRIPTION =
  'Use access keys to send programmatic calls to AWS from the AWS CLI, AWS Tools for ' +
  'PowerShell, AWS SDKs, or direct AWS API calls. You can have a maximum of two access keys ' +
  '(active or inactive) at a time.';
const NO_ACCESS_KEYS_TEXT =
  'No access keys. As a best practice, avoid using long-term credentials like access keys. ' +
  'Instead, use tools which provide short term credentials.';

type KeyAction = 'deactivate' | 'delete';

function LearnMoreLink() {
  return (
    <Link external href={ACCESS_KEYS_DOCUMENTATION_URL} variant="primary" fontSize="inherit">
      Learn more
    </Link>
  );
}

interface DeactivateModalProps {
  userName: string;
  accessKeyId: string;
  onDismiss: () => void;
}

/** Built without a capture. */
function DeactivateAccessKeyModal({ userName, accessKeyId, onDismiss }: DeactivateModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateStatus = useUpdateAccessKeyStatus(userName);

  function deactivate(): void {
    updateStatus.mutate(
      { accessKeyId, status: 'Inactive' },
      {
        onSuccess: () =>
          notify({ type: 'success', content: `Access key ${accessKeyId} deactivated.` }),
        onError: (error) => reportError(error, 'Failed to deactivate the access key'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <Modal
      visible
      header={`Deactivate ${accessKeyId}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateStatus.isPending} onClick={deactivate}>
              Deactivate
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Requests signed with this access key fail until you activate it again.
    </Modal>
  );
}

/** Built without a capture; the key must be inactive first, as in the console. */
function DeleteAccessKeyModal({ userName, accessKeyId, onDismiss }: DeactivateModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteAccessKey = useDeleteAccessKey(userName);

  function confirmDelete(): void {
    deleteAccessKey.mutate(accessKeyId, {
      onSuccess: () => notify({ type: 'success', content: `Access key ${accessKeyId} deleted.` }),
      onError: (error) => reportError(error, 'Failed to delete the access key'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${accessKeyId}?`}
      confirmationText={accessKeyId}
      fieldLabel="To confirm deletion, enter the access key ID in the text input field."
      confirmLabel="Delete"
      loading={deleteAccessKey.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{accessKeyId}</b> permanently? Requests signed with it fail from now on. This action
      cannot be undone.
    </TypedConfirmationModal>
  );
}

interface AccessKeyCardProps {
  userName: string;
  accessKey: AccessKeyDetail;
  onAction: (action: KeyAction) => void;
}

function AccessKeyCard({ userName, accessKey, onAction }: AccessKeyCardProps) {
  const reportError = useReportError();
  const { notify } = useNotifications();
  const updateStatus = useUpdateAccessKeyStatus(userName);
  const isActive = accessKey.status === 'Active';

  function activate(): void {
    updateStatus.mutate(
      { accessKeyId: accessKey.accessKeyId, status: 'Active' },
      {
        onSuccess: () =>
          notify({ type: 'success', content: `Access key ${accessKey.accessKeyId} activated.` }),
        onError: (error) => reportError(error, 'Failed to activate the access key'),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <ButtonDropdown
              ariaLabel={`Actions for ${accessKey.accessKeyId}`}
              loading={updateStatus.isPending}
              items={[
                isActive
                  ? { id: 'deactivate', text: 'Deactivate' }
                  : { id: 'activate', text: 'Activate' },
                {
                  id: 'delete',
                  text: 'Delete',
                  disabled: isActive,
                  disabledReason: 'Deactivate the access key before you delete it.',
                },
              ]}
              onItemClick={({ detail }) => {
                if (detail.id === 'activate') activate();
                if (detail.id === 'deactivate' || detail.id === 'delete') onAction(detail.id);
              }}
            >
              Actions
            </ButtonDropdown>
          }
        >
          {accessKey.accessKeyId}
        </Header>
      }
    >
      <KeyValuePairs
        columns={KEY_COLUMNS}
        items={[
          { label: 'Description', value: accessKey.description ?? EMPTY_VALUE },
          {
            label: 'Status',
            value: (
              <StatusIndicator type={isActive ? 'success' : 'stopped'}>
                {accessKey.status}
              </StatusIndicator>
            ),
          },
          {
            label: 'Last used',
            value: accessKey.lastUsedDate ? formatTimeAgo(accessKey.lastUsedDate) : 'Never',
          },
          { label: 'Created', value: formatTimeAgo(accessKey.createDate) },
          { label: 'Last used region', value: accessKey.lastUsedRegion ?? EMPTY_VALUE },
          { label: 'Last used service', value: accessKey.lastUsedService ?? EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

/** The "Access keys" container, the only one of the Security credentials tab Playground keeps. */
export function AccessKeysContainer({ userName }: { userName: string }) {
  const navigate = useNavigate();
  const { data: accessKeys, error, isPending, refetch } = useAccessKeys(userName);
  const [pendingAction, setPendingAction] = useState<{
    action: KeyAction;
    accessKeyId: string;
  } | null>(null);
  const keyCount = accessKeys?.length ?? 0;
  const createButton = (
    <Button
      disabled={keyCount >= MAX_ACCESS_KEYS}
      onClick={() => navigate(iamPaths.createAccessKey(userName))}
    >
      Create access key
    </Button>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${keyCount})`}
          description={
            <>
              {ACCESS_KEYS_DESCRIPTION} <LearnMoreLink />
            </>
          }
          actions={createButton}
        >
          Access keys
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="access keys"
          onRetry={() => void refetch()}
        />
      )}
      {isPending && <LoadingState text="Loading access keys" />}
      {accessKeys && keyCount === 0 && (
        <Box textAlign="center" color="text-body-secondary" padding={{ vertical: 'm' }}>
          <SpaceBetween size="s">
            <Box color="inherit">
              {NO_ACCESS_KEYS_TEXT} <LearnMoreLink />
            </Box>
            {createButton}
          </SpaceBetween>
        </Box>
      )}
      {accessKeys && keyCount > 0 && (
        <SpaceBetween size="m">
          {accessKeys.map((accessKey) => (
            <AccessKeyCard
              key={accessKey.accessKeyId}
              userName={userName}
              accessKey={accessKey}
              onAction={(action) =>
                setPendingAction({ action, accessKeyId: accessKey.accessKeyId })
              }
            />
          ))}
        </SpaceBetween>
      )}
      {pendingAction?.action === 'deactivate' && (
        <DeactivateAccessKeyModal
          userName={userName}
          accessKeyId={pendingAction.accessKeyId}
          onDismiss={() => setPendingAction(null)}
        />
      )}
      {pendingAction?.action === 'delete' && (
        <DeleteAccessKeyModal
          userName={userName}
          accessKeyId={pendingAction.accessKeyId}
          onDismiss={() => setPendingAction(null)}
        />
      )}
    </Container>
  );
}
