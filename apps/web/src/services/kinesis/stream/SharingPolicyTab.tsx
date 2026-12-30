import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { indentJson } from '../../../utils/json';
import { ConfirmModal } from '../ConfirmModal';
import { kinesisPaths } from '../kinesis-paths';
import { useDeleteSharingPolicy, useSharingPolicy } from '../kinesis-queries';

function DeletePolicyModal({
  streamName,
  onDismiss,
}: {
  streamName: string;
  onDismiss: () => void;
}) {
  const deletion = useDeleteSharingPolicy({ streamName });
  return (
    <ConfirmModal
      title="Delete data stream sharing policy?"
      confirmLabel="Delete"
      action={deletion}
      variables={undefined}
      successText={`The sharing policy of ${streamName} was deleted.`}
      failureTitle="Failed to delete the sharing policy"
      onDismiss={onDismiss}
    >
      Whoever has access to {streamName} only through this policy loses it.
    </ConfirmModal>
  );
}

export function SharingPolicyTab({ streamName }: { streamName: string }) {
  const followLink = useFollowLink();
  const { data: policy, error, refetch } = useSharingPolicy({ streamName });
  const [isDeleting, setIsDeleting] = useState(false);
  const editPath = kinesisPaths.sharingPolicy(streamName);
  const hasPolicy = policy !== undefined && policy !== null;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the sharing policy"
          onRetry={() => void refetch()}
        />
      );
    }
    if (policy === undefined) return <LoadingState text="Loading sharing policy" />;
    if (policy === null) {
      return (
        <EmptyState
          title="No policies"
          description="No policies associated with the data stream."
          action={
            <Button href={editPath} onFollow={followLink}>
              Create policy
            </Button>
          }
        />
      );
    }
    return (
      <JsonBlock text={indentJson(policy)} label="Data stream sharing policy" showCopyButton />
    );
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Resource based policy" />}
            description="You can attach only one data stream sharing policy to a data stream."
            actions={
              hasPolicy ? (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setIsDeleting(true)}>Delete policy</Button>
                  <Button href={editPath} onFollow={followLink}>
                    Edit policy
                  </Button>
                </SpaceBetween>
              ) : (
                <Button href={editPath} disabled={policy === undefined} onFollow={followLink}>
                  Create policy
                </Button>
              )
            }
          >
            Resource based policy
          </Header>
        }
      >
        {renderContent()}
      </Container>
      {isDeleting && (
        <DeletePolicyModal streamName={streamName} onDismiss={() => setIsDeleting(false)} />
      )}
    </>
  );
}
