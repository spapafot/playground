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
import { functionNameFromArn } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useCodeSigningConfig, useDeleteCodeSigningConfig } from './code-signing-api';

export function CodeSigningConfigDetailPage() {
  const { arn = '' } = useParams();
  const navigate = useNavigate();
  const query = useCodeSigningConfig(arn);
  const deleteConfig = useDeleteCodeSigningConfig();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <QueryState
      query={query}
      resourceLabel="code signing configuration"
      notFound={{
        name: arn,
        backHref: lambdaPaths.codeSigningConfigs,
        backText: 'Go to Code signing configurations',
      }}
    >
      {(config) => (
        <SpaceBetween size="l">
          <Header
            variant="h1"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button onClick={() => navigate(lambdaPaths.editCodeSigningConfig(arn))}>
                  Edit
                </Button>
              </SpaceBetween>
            }
          >
            {config.id}
          </Header>
          <Container header={<Header variant="h2">Configuration details</Header>}>
            <KeyValuePairs
              columns={2}
              items={[
                { label: 'Description', value: config.description || EMPTY_VALUE },
                { label: 'Signature validation policy', value: config.untrustedArtifactPolicy },
                { label: 'ARN', value: <CopyableValue label="ARN" value={config.arn} /> },
                { label: 'Last modified', value: formatDateTime(config.lastModified) },
              ]}
            />
          </Container>
          <Table
            items={config.signingProfileVersionArns.map((profileArn) => ({ profileArn }))}
            trackBy="profileArn"
            ariaLabels={{ tableLabel: 'Signing profiles' }}
            columnDefinitions={[
              {
                id: 'arn',
                header: 'Signing profile version ARN',
                cell: (item) => item.profileArn,
                isRowHeader: true,
              },
            ]}
            header={
              <Header variant="h2" counter={`(${config.signingProfileVersionArns.length})`}>
                Signing profiles
              </Header>
            }
          />
          <Table
            items={config.functionArns.map((functionArn) => ({ functionArn }))}
            trackBy="functionArn"
            ariaLabels={{ tableLabel: 'Functions using this configuration' }}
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
            ]}
            header={
              <Header variant="h2" counter={`(${config.functionArns.length})`}>
                Functions using this configuration
              </Header>
            }
            empty={
              <EmptyState title="No functions" description="No function uses this configuration." />
            }
          />
          <ResourceTagsTable resourceArn={config.arn} />
          {isDeleting && (
            <DeleteResourceModal
              resourceType="code signing configuration"
              name={config.id}
              resourceKey={arn}
              mutation={deleteConfig}
              onDismiss={() => setIsDeleting(false)}
              onDeleted={() => navigate(lambdaPaths.codeSigningConfigs)}
            />
          )}
        </SpaceBetween>
      )}
    </QueryState>
  );
}
