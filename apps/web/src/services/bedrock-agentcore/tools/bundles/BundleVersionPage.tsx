import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { toolsPaths } from '../tools-paths';
import { useConfigurationBundleVersion } from '../tools-queries';
import type { ConfigurationBundleVersion } from '../tools-types';
import { branchLabel } from './bundle-branches';
import { BundleComponents } from './BundleComponents';

function VersionDetails({ version }: { version: ConfigurationBundleVersion }) {
  const { bundleId, lineage } = version;
  const [parentId] = lineage.parentVersionIds;
  return (
    <Container header={<Header variant="h2">Version details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Version ID', value: version.versionId },
          {
            label: 'Branch',
            value: lineage.branchName ? branchLabel(lineage.branchName) : EMPTY_VALUE,
          },
          { label: 'Commit message', value: lineage.commitMessage ?? EMPTY_VALUE },
          {
            label: 'Previous version',
            value: parentId ? (
              <RouterLink href={toolsPaths.bundleVersion(bundleId, parentId)}>
                {parentId}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Created by', value: lineage.createdByName ?? EMPTY_VALUE },
          { label: 'Version created', value: formatDateTime(version.versionCreatedAt) },
        ]}
      />
    </Container>
  );
}

/** Built without a capture: one version of a configuration bundle with its components. */
export function BundleVersionPage() {
  const { bundleId = '', versionId = '' } = useParams();
  const { data: version, error, refetch } = useConfigurationBundleVersion(bundleId, versionId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Version not found"
        message={`Version ${versionId} does not exist in the emulator.`}
        backHref={toolsPaths.bundle(bundleId)}
        backText="Go to the configuration bundle"
      />
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">{versionId}</Header>}>
      {version ? (
        <SpaceBetween size="l">
          <VersionDetails version={version} />
          <BundleComponents components={version.components} />
        </SpaceBetween>
      ) : error ? (
        <ResourceErrorAlert error={error} resourceLabel="version" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading version" />
      )}
    </ContentLayout>
  );
}
