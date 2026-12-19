import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useDeleteTablePolicy, useTablePolicy } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';

/** Pretty-prints the stored policy; DynamoDB keeps it as it was sent. */
export function formatPolicy(policy: string): string {
  try {
    return JSON.stringify(JSON.parse(policy), null, 2);
  } catch {
    return policy;
  }
}

function DeletePolicyModal({ table, onDismiss }: { table: TableDetail; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deletePolicy = useDeleteTablePolicy(table.name);

  function confirm(): void {
    deletePolicy.mutate(undefined, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The resource-based policy of ${table.name} was deleted.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to delete the resource-based policy'),
    });
  }

  return (
    <Modal
      visible
      header="Delete resource-based policy?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deletePolicy.isPending} onClick={confirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Principals that the policy allows lose that access to {table.name}. You can&apos;t undo this
      action.
    </Modal>
  );
}

/** Built without a capture: the table's resource-based policy. */
export function PermissionsTab({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const policy = useTablePolicy(table.name);
  const [isDeleting, setIsDeleting] = useState(false);
  const document = policy.data?.policy ?? null;
  const editHref = dynamodbPaths.editPolicy(table.name);

  function renderContent() {
    if (policy.error) {
      return (
        <ResourceErrorAlert
          error={policy.error}
          resourceLabel="resource-based policy"
          onRetry={() => void policy.refetch()}
        />
      );
    }
    if (policy.isPending) {
      return <LoadingState text="Loading policy" />;
    }
    if (!document) {
      return (
        <EmptyState
          title="No resource-based policy"
          description="This table has no resource-based policy. Access depends on identity-based policies only."
          action={
            <Button href={editHref} onFollow={followLink}>
              Create table policy
            </Button>
          }
        />
      );
    }
    return <JsonBlock text={formatPolicy(document)} label="Resource-based policy" showCopyButton />;
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Resource-based policy" />}
            description="A resource-based policy controls which principals can access the table and what they can do."
            actions={
              document ? (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                  <Button href={editHref} onFollow={followLink}>
                    Edit
                  </Button>
                </SpaceBetween>
              ) : undefined
            }
          >
            Resource-based policy for table
          </Header>
        }
      >
        {renderContent()}
      </Container>
      {isDeleting && <DeletePolicyModal table={table} onDismiss={() => setIsDeleting(false)} />}
    </>
  );
}
