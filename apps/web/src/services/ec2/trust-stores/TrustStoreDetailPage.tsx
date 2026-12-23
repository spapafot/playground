import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useReportError } from '../../../shell/notifications';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { ElbTagsModal, ElbTagsTab } from '../load-balancers/ElbTags';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { trustStoresApi, type TrustStoreSummary } from './trust-stores-api';
import {
  useDownloadPemFile,
  useTrustStore,
  useTrustStoreAssociations,
  useTrustStoreMutation,
  useTrustStoreTags,
} from './trust-stores-queries';
import { RevocationsTab } from './RevocationsTab';
import { DeleteTrustStoreModal, TrustStoreStatus, UpdateCaBundleModal } from './TrustStoreParts';

const DETAIL_COLUMNS = 3;

type ActionId = 'update-ca-bundle' | 'download-ca-bundle' | 'manage-tags' | 'delete';

function AssociationsTab({ trustStore }: { trustStore: TrustStoreSummary }) {
  const associations = useTrustStoreAssociations(trustStore.name);
  return (
    <Table
      items={associations.data ?? []}
      trackBy="resourceArn"
      loading={associations.isPending}
      loadingText="Loading associations"
      header={
        <Header variant="h2" counter={`(${associations.data?.length ?? 0})`}>
          Associations
        </Header>
      }
      empty={
        <EmptyState
          title="No associations"
          description={
            associations.error
              ? associations.error.message
              : 'This trust store is not used by any listener.'
          }
        />
      }
      columnDefinitions={[
        {
          id: 'resourceArn',
          header: 'Resource ARN',
          cell: (association) => (
            <CopyableValue label="Resource ARN" value={association.resourceArn} />
          ),
          isRowHeader: true,
        },
      ]}
    />
  );
}

export function TrustStoreDetailPage() {
  const { trustStoreName = '' } = useParams();
  const navigate = useNavigate();
  const trustStore = useTrustStore(trustStoreName);
  const tags = useTrustStoreTags(trustStoreName);
  const saveTags = useTrustStoreMutation((next: Ec2Tag[]) =>
    trustStoresApi.setTags(trustStoreName, next),
  );
  const download = useDownloadPemFile();
  const reportError = useReportError();
  const [open, setOpen] = useState<ActionId | null>(null);
  const close = () => setOpen(null);

  if (isNotFound(trustStore.error)) {
    return (
      <NotFoundState
        title="Trust store not found"
        message={`The trust store ${trustStoreName} does not exist.`}
        backHref={ec2Paths.trustStores}
        backText="Go to Trust stores"
      />
    );
  }

  function runAction(id: ActionId): void {
    if (id !== 'download-ca-bundle') {
      setOpen(id);
      return;
    }
    download.mutate(() => trustStoresApi.getCaBundle(trustStoreName), {
      onError: (error) => reportError(error, 'Failed to download the CA bundle'),
    });
  }

  const data = trustStore.data;
  return (
    <>
      <SpaceBetween size="l">
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh trust store"
                onClick={() => void trustStore.refetch()}
              />
              <ButtonDropdown
                ariaLabel="Actions"
                disabled={!data}
                items={[
                  { id: 'update-ca-bundle', text: 'Update CA bundle' },
                  { id: 'download-ca-bundle', text: 'Download CA bundle' },
                  { id: 'manage-tags', text: 'Manage tags', disabled: !tags.data },
                  { id: 'delete', text: 'Delete trust store' },
                ]}
                onItemClick={({ detail }) => runAction(detail.id as ActionId)}
              >
                Actions
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          {trustStoreName}
        </Header>
        {trustStore.error && (
          <ResourceErrorAlert
            error={trustStore.error}
            resourceLabel="the trust store"
            onRetry={() => void trustStore.refetch()}
          />
        )}
        <Container header={<Header variant="h2">Details</Header>}>
          {trustStore.isPending && <LoadingState text="Loading trust store" />}
          {data && (
            <KeyValuePairs
              columns={DETAIL_COLUMNS}
              items={[
                { label: 'Trust store name', value: data.name },
                { label: 'Status', value: <TrustStoreStatus status={data.status} /> },
                {
                  label: 'Trust store ARN',
                  value: <CopyableValue label="Trust store ARN" value={data.arn} />,
                },
                {
                  label: 'Number of CA certificates',
                  value: formatValue(data.numberOfCaCertificates),
                },
                { label: 'Total revoked entries', value: formatValue(data.totalRevokedEntries) },
              ]}
            />
          )}
        </Container>
        {data && (
          <Tabs
            ariaLabel="Trust store details"
            tabs={[
              {
                id: 'associations',
                label: 'Associations',
                content: <AssociationsTab trustStore={data} />,
              },
              {
                id: 'revocations',
                label: 'Certificate revocation lists',
                content: <RevocationsTab trustStore={data} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: <ElbTagsTab tags={tags} onSave={saveTags.mutateAsync} />,
              },
            ]}
          />
        )}
      </SpaceBetween>
      {data && open === 'update-ca-bundle' && (
        <UpdateCaBundleModal trustStore={data} onDismiss={close} />
      )}
      {open === 'manage-tags' && tags.data && (
        <ElbTagsModal tags={tags.data} onSave={saveTags.mutateAsync} onDismiss={close} />
      )}
      {data && open === 'delete' && (
        <DeleteTrustStoreModal
          trustStore={data}
          onDismiss={close}
          onDeleted={() => navigate(ec2Paths.trustStores)}
        />
      )}
    </>
  );
}
