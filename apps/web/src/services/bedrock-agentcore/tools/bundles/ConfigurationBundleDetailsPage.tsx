import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { formatJson } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import {
  useConfigurationBundle,
  useConfigurationBundleVersion,
  useDeleteConfigurationBundle,
} from '../tools-queries';
import type { ConfigurationBundle } from '../tools-types';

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

function BundleComponents({ bundle }: { bundle: ConfigurationBundle }) {
  return (
    <Container header={<Header counter={`(${bundle.components.length})`}>Components</Header>}>
      {bundle.components.length === 0 ? (
        <Box color="text-body-secondary">This bundle has no components.</Box>
      ) : (
        <SpaceBetween size="s">
          {bundle.components.map((component) => (
            <ExpandableSection key={component.id} headerText={component.id} defaultExpanded>
              <JsonBlock
                label={`Configuration of ${component.id}`}
                text={formatJson(component.configuration)}
                showCopyButton
              />
            </ExpandableSection>
          ))}
        </SpaceBetween>
      )}
    </Container>
  );
}

/** ListConfigurationBundleVersions is a stub, so only the current version is listed. */
function BundleVersions({ bundle }: { bundle: ConfigurationBundle }) {
  const {
    data: version,
    error,
    isPending,
    refetch,
  } = useConfigurationBundleVersion(bundle.id, bundle.versionId);
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="versions" onRetry={() => void refetch()} />
    );
  }
  return (
    <Table
      items={version ? [version] : []}
      trackBy="versionId"
      variant="container"
      loading={isPending && bundle.versionId !== null}
      loadingText="Loading versions"
      empty={<Box textAlign="center">No versions</Box>}
      header={<Header counter={`(${version ? 1 : 0})`}>Versions</Header>}
      columnDefinitions={[
        {
          id: 'versionId',
          header: 'Version ID',
          cell: (item) => item.versionId,
          isRowHeader: true,
        },
        { id: 'branch', header: 'Branch', cell: (item) => item.lineage.branchName ?? EMPTY_VALUE },
        {
          id: 'commitMessage',
          header: 'Commit message',
          cell: (item) => item.lineage.commitMessage ?? EMPTY_VALUE,
        },
        {
          id: 'createdBy',
          header: 'Created by',
          cell: (item) => item.lineage.createdByName ?? EMPTY_VALUE,
        },
        {
          id: 'versionCreatedAt',
          header: 'Version created',
          cell: (item) => formatDateTime(item.versionCreatedAt),
        },
      ]}
    />
  );
}

/** Built without a capture: the bundle, its components and its current version. */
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
        <BundleComponents bundle={bundle} />
        <BundleVersions bundle={bundle} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button disabled={!bundle} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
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
