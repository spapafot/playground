import Button from '@cloudscape-design/components/button';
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
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { QueryState, ResourceNotFound } from '../components/QueryState';
import { formatPackageSize, formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import {
  layerDownloadUrl,
  useDeleteLayerVersion,
  useLayerVersion,
  useLayerVersions,
  type LayerVersionDetail,
} from './layers-api';
import { formatArchitectures, formatRuntimes } from './LayerListPage';

function VersionsTable({ layerName }: { layerName: string }) {
  const { data: versions, error, isPending, refetch } = useLayerVersions(layerName);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="layer versions"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      items={versions ?? []}
      trackBy="version"
      loading={isPending}
      loadingText="Loading versions"
      ariaLabels={{ tableLabel: 'Versions' }}
      header={
        <Header variant="h2" counter={`(${versions?.length ?? 0})`}>
          All versions
        </Header>
      }
      columnDefinitions={[
        {
          id: 'version',
          header: 'Version',
          cell: ({ version }) => (
            <RouterLink href={lambdaPaths.layerVersion(layerName, version)}>{version}</RouterLink>
          ),
          isRowHeader: true,
        },
        { id: 'arn', header: 'Version ARN', cell: (item) => item.layerVersionArn },
        {
          id: 'description',
          header: 'Description',
          cell: (item) => item.description || EMPTY_VALUE,
        },
        { id: 'created', header: 'Created', cell: (item) => formatRelativeTime(item.createdDate) },
      ]}
    />
  );
}

function FunctionsTable({ functionNames }: { functionNames: string[] }) {
  return (
    <Table
      items={functionNames.map((functionName) => ({ functionName }))}
      trackBy="functionName"
      ariaLabels={{ tableLabel: 'Functions using this version' }}
      header={
        <Header variant="h2" counter={`(${functionNames.length})`}>
          Functions using this version
        </Header>
      }
      empty={<EmptyState title="No functions" description="No function uses this layer version." />}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Function name',
          cell: ({ functionName }) => (
            <RouterLink href={lambdaPaths.function(functionName)}>{functionName}</RouterLink>
          ),
          isRowHeader: true,
        },
      ]}
    />
  );
}

function LayerVersionDetails({ layer }: { layer: LayerVersionDetail }) {
  return (
    <Container header={<Header variant="h2">Version details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Version', value: layer.version },
          { label: 'Description', value: layer.description || EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(layer.createdDate) },
          { label: 'License', value: layer.licenseInfo || EMPTY_VALUE },
          { label: 'Compatible runtimes', value: formatRuntimes(layer.compatibleRuntimes) },
          {
            label: 'Compatible architectures',
            value: formatArchitectures(layer.compatibleArchitectures),
          },
          { label: 'Package size', value: formatPackageSize(layer.codeSize) },
          {
            label: 'Version ARN',
            value: <CopyableValue label="Version ARN" value={layer.layerVersionArn} />,
          },
        ]}
      />
    </Container>
  );
}

/** One version of a layer, with the layer's other versions and the functions that use it. */
export function LayerVersionPage() {
  const { layer: layerName = '', version: versionParam = '' } = useParams();
  const key = { layerName, version: Number(versionParam) };
  const navigate = useNavigate();
  const query = useLayerVersion(key);
  const deleteVersion = useDeleteLayerVersion();
  const [isDeleting, setIsDeleting] = useState(false);
  // Without the header, whose actions would offer to change a layer that does not exist
  if (isNotFound(query.error)) {
    return (
      <ResourceNotFound
        resourceLabel="layer version"
        target={{
          name: `${layerName}:${versionParam}`,
          backHref: lambdaPaths.layers,
          backText: 'Go to Layers',
        }}
      />
    );
  }
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!query.data} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
            <Button
              iconName="download"
              href={layerDownloadUrl(key)}
              download
              disabled={!query.data}
            >
              Download
            </Button>
            <Button
              variant="primary"
              onClick={() => navigate(lambdaPaths.createLayerVersion(layerName))}
            >
              Create version
            </Button>
          </SpaceBetween>
        }
      >
        {layerName}
      </Header>
      <QueryState query={query} resourceLabel="layer version">
        {(layer) => (
          <SpaceBetween size="l">
            <LayerVersionDetails layer={layer} />
            <Tabs
              ariaLabel="Layer version"
              tabs={[
                {
                  id: 'versions',
                  label: 'Versions',
                  content: <VersionsTable layerName={layerName} />,
                },
                {
                  id: 'functions',
                  label: 'Functions using this version',
                  content: <FunctionsTable functionNames={layer.functionNames} />,
                },
              ]}
            />
          </SpaceBetween>
        )}
      </QueryState>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="layer version"
          name={`${layerName} ${key.version}`}
          resourceKey={key}
          mutation={deleteVersion}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(lambdaPaths.layers)}
        >
          Delete version {key.version} of the layer <b>{layerName}</b>? New functions can no longer
          use it. Functions that already use it keep working.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}
