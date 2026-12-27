import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../../components/ResourceTable';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { toolsPaths } from '../tools-paths';
import {
  useConfigurationBundle,
  useConfigurationBundleVersions,
  useDeleteConfigurationBundle,
} from '../tools-queries';
import type { BundleVersionSummary, ConfigurationBundle } from '../tools-types';
import { BundleComponents } from './BundleComponents';

function BundleDetails({ bundle }: { bundle: ConfigurationBundle }) {
  return (
    <Container header={<Header variant="h2">Configuration bundle details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: bundle.name },
          { label: 'Bundle ID', value: bundle.id },
          { label: 'Bundle ARN', value: <CopyableValue label="Bundle ARN" value={bundle.arn} /> },
          { label: 'Description', value: bundle.description ?? EMPTY_VALUE },
          { label: 'Current version', value: bundle.versionId ?? EMPTY_VALUE },
          { label: 'Branch', value: bundle.lineage.branchName ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(bundle.createdAt) },
          { label: 'Last updated', value: formatDateTime(bundle.updatedAt) },
        ]}
      />
    </Container>
  );
}

function versionColumns(bundleId: string): TableProps.ColumnDefinition<BundleVersionSummary>[] {
  return [
    {
      id: 'versionId',
      header: 'Version ID',
      cell: ({ versionId }) => (
        <RouterLink href={toolsPaths.bundleVersion(bundleId, versionId)}>{versionId}</RouterLink>
      ),
      sortingField: 'versionId',
      isRowHeader: true,
      width: 330,
    },
    {
      id: 'branch',
      header: 'Branch',
      cell: ({ lineage }) => lineage.branchName ?? EMPTY_VALUE,
      width: 140,
    },
    {
      id: 'commitMessage',
      header: 'Commit message',
      cell: ({ lineage }) => lineage.commitMessage ?? EMPTY_VALUE,
      width: 240,
    },
    {
      id: 'createdBy',
      header: 'Created by',
      cell: ({ lineage }) => lineage.createdByName ?? EMPTY_VALUE,
      width: 140,
    },
    {
      id: 'versionCreatedAt',
      header: 'Version created',
      cell: ({ versionCreatedAt }) => formatDateTime(versionCreatedAt),
      sortingField: 'versionCreatedAt',
      width: 230,
    },
  ];
}

function BundleVersions({ bundleId }: { bundleId: string }) {
  return (
    <ResourceTable
      title="Versions"
      variant="container"
      query={useConfigurationBundleVersions(bundleId)}
      columnDefinitions={versionColumns(bundleId)}
      defaultSorting={{ columnId: 'versionCreatedAt', isDescending: true }}
      getKey={({ versionId }) => versionId}
      getName={({ versionId }) => versionId}
      getSearchTexts={({ versionId, lineage }) => [
        versionId,
        lineage.branchName ?? '',
        lineage.commitMessage ?? '',
      ]}
      emptyTitle="No versions"
      emptyDescription="No versions to display."
    />
  );
}

/** Built without a capture: the bundle, the components of its current version, its versions. */
export function ConfigurationBundleDetailsPage() {
  const { bundleId = '' } = useParams();
  const navigate = useNavigate();
  const { data: bundle, error, isPending, refetch } = useConfigurationBundle(bundleId);
  const deleteBundle = useDeleteConfigurationBundle();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Configuration bundle not found"
        message={`Configuration bundle ${bundleId} does not exist in the emulator.`}
        backHref={toolsPaths.gateways('configuration-bundles')}
        backText="Go to Configuration bundles"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="configuration bundle"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !bundle) return <LoadingState text="Loading configuration bundle" />;
    return (
      <SpaceBetween size="l">
        <BundleDetails bundle={bundle} />
        <BundleComponents components={bundle.components} />
        <BundleVersions bundleId={bundle.id} />
        <ResourceTags arn={bundle.arn} resourceType="configuration bundle" />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!bundle} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button
                variant="primary"
                disabled={!bundle}
                onClick={() => navigate(toolsPaths.editBundle(bundleId))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {bundle?.name ?? bundleId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && bundle && (
        <DeleteResourceModal
          label="configuration bundle"
          title="Configuration bundle"
          name={bundle.name}
          isDeleting={deleteBundle.isPending}
          deleteResource={() => deleteBundle.mutateAsync(bundle.id)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(toolsPaths.gateways('configuration-bundles'))}
        />
      )}
    </ContentLayout>
  );
}
