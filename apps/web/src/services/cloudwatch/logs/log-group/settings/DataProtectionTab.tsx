import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { JsonBlock } from '../../../../../components/JsonBlock';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { cloudwatchPaths } from '../../../cloudwatch-paths';
import { DeleteSettingModal } from './DeleteSettingModal';
import { EditDataProtectionModal } from './EditDataProtectionModal';
import { DATA_IDENTIFIER_LABELS } from './data-identifiers';
import { useDataProtectionPolicy, useDeleteDataProtectionPolicy } from './log-settings-queries';

type OpenModal = 'edit' | 'delete' | null;

export function DataProtectionTab({ logGroupName }: { logGroupName: string }) {
  const { data: policy, error, isPending, refetch } = useDataProtectionPolicy(logGroupName);
  const deletion = useDeleteDataProtectionPolicy(logGroupName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="data protection policy"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading data protection policy" />;

  const createButton = (
    <Button onClick={() => setOpenModal('edit')}>Create data protection policy</Button>
  );
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="Mask sensitive data as it is ingested, and audit where it is found."
            actions={
              policy && (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setOpenModal('delete')}>Delete</Button>
                  <Button onClick={() => setOpenModal('edit')}>Edit</Button>
                </SpaceBetween>
              )
            }
          >
            Data protection
          </Header>
        }
      >
        {policy ? (
          <SpaceBetween size="l">
            <KeyValuePairs
              columns={3}
              items={[
                {
                  label: 'Data identifiers',
                  value: policy.dataIdentifiers
                    .map((name) => DATA_IDENTIFIER_LABELS[name] ?? name)
                    .join(', '),
                },
                {
                  label: 'Audit destination',
                  value: policy.auditLogGroupName ? (
                    <RouterLink href={cloudwatchPaths.logGroup(policy.auditLogGroupName)}>
                      {policy.auditLogGroupName}
                    </RouterLink>
                  ) : (
                    EMPTY_VALUE
                  ),
                },
                { label: 'Last updated', value: formatDateTime(policy.lastUpdatedTime) },
              ]}
            />
            <JsonBlock text={policy.document} label="Policy document" showCopyButton />
          </SpaceBetween>
        ) : (
          <EmptyState
            title="No data protection policy"
            description="This log group has no data protection policy."
            action={createButton}
          />
        )}
      </Container>
      {openModal === 'edit' && (
        <EditDataProtectionModal
          logGroupName={logGroupName}
          policy={policy ?? null}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteSettingModal
          setting="data protection policy"
          logGroupName={logGroupName}
          deletion={deletion}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
