import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useAccessControl } from '../cloudfront-queries';
import {
  ORIGIN_TYPE_LABELS,
  SIGNING_PROTOCOL_LABELS,
  signingBehaviorLabel,
} from './access-control-form';
import { DeleteAccessControlModal } from './DeleteAccessControlModal';
import { EditAccessControlModal } from './EditAccessControlModal';

/** Built without a capture. */
export function AccessControlPage() {
  const { accessControlId = '' } = useParams();
  const navigate = useNavigate();
  const { data: control, error, refetch } = useAccessControl(accessControlId);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const close = () => setDialog(null);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Origin access control not found"
        message={`The origin access control ${accessControlId} does not exist.`}
        backHref={cloudFrontPaths.originAccess}
        backText="View all origin access controls"
      />
    );
  }
  if (error && !control) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="origin access control"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!control) return <LoadingState text="Loading origin access control" />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setDialog('edit')}>Edit</Button>
              <Button onClick={() => setDialog('delete')}>Delete</Button>
            </SpaceBetween>
          }
        >
          {control.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'ID', value: <CopyableValue label="ID" value={control.id} /> },
              { label: 'Description', value: orEmpty(control.description) },
              {
                label: 'Origin type',
                value: ORIGIN_TYPE_LABELS[control.originType] ?? control.originType,
              },
              {
                label: 'Signing behavior',
                value: signingBehaviorLabel(control.signingBehavior),
              },
              {
                label: 'Signing protocol',
                value: SIGNING_PROTOCOL_LABELS[control.signingProtocol] ?? control.signingProtocol,
              },
            ]}
          />
        </Container>
        <Table
          header={
            <Header variant="h2" counter={`(${control.usedBy.length})`}>
              Origins that use this control
            </Header>
          }
          items={control.usedBy}
          trackBy={({ distributionId, originId }) => `${distributionId}/${originId}`}
          wrapLines
          columnDefinitions={[
            {
              id: 'distribution',
              header: 'Distribution',
              cell: ({ distributionId }) => (
                <RouterLink href={cloudFrontPaths.distribution(distributionId, 'origins')}>
                  {distributionId}
                </RouterLink>
              ),
            },
            { id: 'origin', header: 'Origin', cell: ({ originId }) => originId },
          ]}
          empty={<EmptyState title="No origins" description="No distribution uses this control." />}
        />
      </SpaceBetween>
      {dialog === 'edit' && <EditAccessControlModal id={control.id} onDismiss={close} />}
      {dialog === 'delete' && (
        <DeleteAccessControlModal
          control={control}
          onDismiss={close}
          onDeleted={() => navigate(cloudFrontPaths.originAccess)}
        />
      )}
    </ContentLayout>
  );
}
