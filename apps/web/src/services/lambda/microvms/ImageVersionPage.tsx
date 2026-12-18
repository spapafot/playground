import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { QueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { roleNameFromArn } from '../lambda-format';
import { externalPaths } from '../lambda-paths';
import { useMicrovmImageVersion, type MicrovmImageVersionDetail } from './microvms-api';
import { MicrovmState, stateLabel } from './MicrovmState';
import { NetworkValue } from './NetworkValue';

function VersionDetails({ version }: { version: MicrovmImageVersionDetail }) {
  const roleName = version.buildRoleArn ? roleNameFromArn(version.buildRoleArn) : null;
  const baseImage = version.baseImageArn?.split(':').pop();
  return (
    <Container header={<Header variant="h2">Version details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Build state', value: <MicrovmState state={version.state} /> },
          { label: 'Status', value: <MicrovmState state={version.status} /> },
          { label: 'State reason', value: version.stateReason ?? EMPTY_VALUE },
          { label: 'Description', value: version.description || EMPTY_VALUE },
          {
            label: 'Base image',
            value: baseImage
              ? `${baseImage} (version ${version.baseImageVersion ?? 'latest'})`
              : EMPTY_VALUE,
          },
          { label: 'Code location', value: version.codeUri ?? EMPTY_VALUE },
          { label: 'Outbound network', value: <NetworkValue arn={version.networkConnectorArn} /> },
          {
            label: 'Build role',
            value: roleName ? (
              <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Architectures', value: version.architectures.join(', ') || EMPTY_VALUE },
          {
            label: 'Minimum memory',
            value:
              version.minimumMemoryInMiB === null
                ? EMPTY_VALUE
                : `${version.minimumMemoryInMiB} MiB`,
          },
          {
            label: 'Additional OS capabilities',
            value: version.allOsCapabilities ? 'All' : 'None',
          },
          { label: 'AWS KMS key', value: version.kmsKeyArn ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(version.createdAt) },
        ]}
      />
    </Container>
  );
}

function BuildsTable({ version }: { version: MicrovmImageVersionDetail }) {
  return (
    <Table
      items={version.builds}
      trackBy="buildId"
      variant="container"
      columnDefinitions={[
        { id: 'buildId', header: 'Build ID', cell: (item) => item.buildId, isRowHeader: true },
        { id: 'state', header: 'State', cell: (item) => <MicrovmState state={item.state} /> },
        { id: 'reason', header: 'State reason', cell: (item) => item.stateReason ?? EMPTY_VALUE },
        {
          id: 'architecture',
          header: 'Architecture',
          cell: (item) => item.architecture ?? EMPTY_VALUE,
        },
        {
          id: 'chipset',
          header: 'Chipset',
          cell: (item) =>
            item.chipset
              ? `${stateLabel(item.chipset)} ${item.chipsetGeneration ?? ''}`.trim()
              : EMPTY_VALUE,
        },
        { id: 'createdAt', header: 'Created', cell: (item) => formatDateTime(item.createdAt) },
      ]}
      header={
        <Header
          variant="h2"
          counter={`(${version.builds.length})`}
          description="One build per chipset that can run the version."
        >
          Builds
        </Header>
      }
    />
  );
}

export function ImageVersionPage() {
  const { image: name = '', version: versionId = '' } = useParams();
  const query = useMicrovmImageVersion(name, versionId);
  return (
    <QueryState
      query={query}
      resourceLabel="image version"
      notFound={{
        name: versionId,
        backHref: lambdaPaths.microvmImage(name),
        backText: 'Go to the image',
      }}
    >
      {(version) => (
        <SpaceBetween size="l">
          <Header variant="h1">Version {version.version}</Header>
          <VersionDetails version={version} />
          <TagsTable
            tags={version.environment}
            title="Environment variables"
            emptyDescription="This version has no environment variables."
          />
          <BuildsTable version={version} />
        </SpaceBetween>
      )}
    </QueryState>
  );
}
