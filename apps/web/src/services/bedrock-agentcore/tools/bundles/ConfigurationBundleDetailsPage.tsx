import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { toolsPaths } from '../tools-paths';
import { useConfigurationBundle } from '../tools-queries';
import type { ConfigurationBundle } from '../tools-types';
import { BranchesTable } from './BranchesTable';
import { BundleComponents } from './BundleComponents';
import { DeleteBundleModal } from './DeleteBundleModal';

function BundleDetails({ bundle }: { bundle: ConfigurationBundle }) {
  return (
    <Container header={<Header variant="h2">Configuration bundle details</Header>}>
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'Name', value: bundle.name },
          { label: 'Description', value: bundle.description ?? EMPTY_VALUE },
          {
            label: 'Configuration bundle ID',
            value: <CopyableValue label="Configuration bundle ID" value={bundle.id} />,
          },
          { label: 'Component configurations', value: bundle.components.length },
          {
            label: 'Configuration bundle ARN',
            value: <CopyableValue label="Configuration bundle ARN" value={bundle.arn} />,
          },
          { label: 'Current version', value: bundle.versionId ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(bundle.createdAt) },
          { label: 'Last updated', value: formatDateTime(bundle.updatedAt) },
        ]}
      />
    </Container>
  );
}

/** The console shows the components on the page of a version only. */
export function ConfigurationBundleDetailsPage() {
  const { bundleId = '' } = useParams();
  const navigate = useNavigate();
  const { data: bundle, error, isPending, refetch } = useConfigurationBundle(bundleId);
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
        <BranchesTable bundleId={bundle.id} />
        <BundleComponents components={bundle.components} />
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
        <DeleteBundleModal
          bundle={bundle}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(toolsPaths.gateways('configuration-bundles'))}
        />
      )}
    </ContentLayout>
  );
}
