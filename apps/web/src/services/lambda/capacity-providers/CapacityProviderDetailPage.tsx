import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { QueryState } from '../components/QueryState';
import { ResourceTagsTable } from '../components/ResourceTagsTable';
import { functionNameFromArn, roleNameFromArn } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import {
  useCapacityProvider,
  useDeleteCapacityProvider,
  type CapacityProvider,
  type CapacityProviderDetail,
} from './capacity-providers-api';
import { CapacityProviderState } from './CapacityProviderState';

function describeInstanceTypes(provider: CapacityProvider): string {
  if (provider.allowedInstanceTypes.length > 0) {
    return `Only ${provider.allowedInstanceTypes.join(', ')}`;
  }
  if (provider.excludedInstanceTypes.length > 0) {
    return `All except ${provider.excludedInstanceTypes.join(', ')}`;
  }
  return 'Chosen by Lambda';
}

function ProviderDetails({ provider }: { provider: CapacityProvider }) {
  const { operatorRoleArn, targetCpuUtilization } = provider;
  const roleName = roleNameFromArn(operatorRoleArn);
  return (
    <Container header={<Header variant="h2">Capacity provider details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'State', value: <CapacityProviderState state={provider.state} /> },
          { label: 'ARN', value: <CopyableValue label="ARN" value={provider.arn} /> },
          { label: 'Last modified', value: formatDateTime(provider.lastModified) },
          {
            label: 'Capacity provider operator role',
            value: <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>,
          },
          { label: 'Architecture', value: provider.architecture ?? EMPTY_VALUE },
          { label: 'Instance types', value: describeInstanceTypes(provider) },
          { label: 'Maximum vCPU count', value: provider.maxVCpuCount ?? EMPTY_VALUE },
          {
            label: 'Scaling mode',
            value:
              targetCpuUtilization === null
                ? 'Automatic'
                : `Manual, ${targetCpuUtilization}% average CPU utilization`,
          },
          { label: 'AWS KMS key', value: provider.kmsKeyArn ?? 'AWS managed key' },
          { label: 'Subnets', value: provider.subnetIds.join(', ') || EMPTY_VALUE },
          { label: 'Security groups', value: provider.securityGroupIds.join(', ') || EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

function FunctionVersionsTable({ provider }: { provider: CapacityProviderDetail }) {
  const { functionVersions } = provider;
  return (
    <Table
      items={functionVersions}
      trackBy="functionArn"
      ariaLabels={{ tableLabel: 'Function versions' }}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Function name',
          cell: ({ functionArn }) => (
            <RouterLink href={lambdaPaths.function(functionNameFromArn(functionArn))}>
              {functionNameFromArn(functionArn)}
            </RouterLink>
          ),
          isRowHeader: true,
        },
        {
          id: 'version',
          header: 'Version',
          cell: ({ functionArn }) => functionArn.slice(functionArn.lastIndexOf(':') + 1),
        },
        { id: 'state', header: 'State', cell: ({ state }) => state ?? EMPTY_VALUE },
      ]}
      header={
        <Header
          variant="h2"
          counter={`(${functionVersions.length})`}
          description="The published versions of the functions that run on this capacity provider."
        >
          Function versions
        </Header>
      }
      empty={
        <EmptyState
          title="No function versions"
          description="Choose this capacity provider when you create a function, then publish a version."
        />
      }
    />
  );
}

export function CapacityProviderDetailPage() {
  const { provider: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useCapacityProvider(name);
  const deleteProvider = useDeleteCapacityProvider();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <QueryState
      query={query}
      resourceLabel="capacity provider"
      notFound={{
        name: name,
        backHref: lambdaPaths.capacityProviders,
        backText: 'Go to Capacity providers',
      }}
    >
      {(provider) => (
        <SpaceBetween size="l">
          <Header
            variant="h1"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button onClick={() => navigate(lambdaPaths.editCapacityProvider(name))}>
                  Edit
                </Button>
              </SpaceBetween>
            }
          >
            {provider.name}
          </Header>
          <ProviderDetails provider={provider} />
          <FunctionVersionsTable provider={provider} />
          <ResourceTagsTable resourceArn={provider.arn} />
          {isDeleting && (
            <DeleteResourceModal
              resourceType="capacity provider"
              name={provider.name}
              resourceKey={provider.name}
              mutation={deleteProvider}
              onDismiss={() => setIsDeleting(false)}
              onDeleted={() => navigate(lambdaPaths.capacityProviders)}
            />
          )}
        </SpaceBetween>
      )}
    </QueryState>
  );
}
