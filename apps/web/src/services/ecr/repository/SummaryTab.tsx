import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import {
  countPolicyStatements,
  formatEcrDateTime,
  formatEncryptionType,
  formatRepositoryTagCount,
  formatStatementCount,
} from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { usePolicy, useRepositoryTags } from '../ecr-queries';
import type { RepositorySummary } from '../ecr-types';
import { formatRuleCount, lifecycleRulesOf } from '../lifecycle/lifecycle-model';
import { useLifecyclePolicy } from '../lifecycle/lifecycle-queries';
import { formatScanFrequency } from '../scanning/scan-format';
import { useScanSettings } from '../scanning/scanning-queries';
import { PullCountsContainer } from './PullCountsContainer';

interface SummaryTabProps {
  repository: RepositorySummary;
  onRefresh: () => void;
}

function ConfigurationContainer({ repositoryName }: { repositoryName: string }) {
  const policy = usePolicy(repositoryName);
  const tags = useRepositoryTags(repositoryName);
  const lifecyclePolicy = useLifecyclePolicy(repositoryName);
  const statements = policy.data === undefined ? null : countPolicyStatements(policy.data);
  const tagCount = tags.data === undefined ? null : Object.keys(tags.data).length;

  return (
    <Container header={<Header variant="h2">Configuration</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Lifecycle policy',
            value:
              lifecyclePolicy.data === undefined ? (
                EMPTY_VALUE
              ) : (
                <RouterLink href={ecrPaths.repository(repositoryName, 'lifecycle')}>
                  {formatRuleCount(lifecycleRulesOf(lifecyclePolicy.data).length)}
                </RouterLink>
              ),
          },
          {
            label: 'Permissions',
            value:
              statements === null ? (
                EMPTY_VALUE
              ) : (
                <RouterLink href={ecrPaths.repository(repositoryName, 'permissions')}>
                  {formatStatementCount(statements)}
                </RouterLink>
              ),
          },
          {
            label: 'AWS tags',
            value:
              tagCount === null ? (
                EMPTY_VALUE
              ) : (
                <RouterLink href={ecrPaths.repository(repositoryName, 'tags')}>
                  {formatRepositoryTagCount(tagCount)}
                </RouterLink>
              ),
          },
        ]}
      />
    </Container>
  );
}

export function SummaryTab({ repository, onRefresh }: SummaryTabProps) {
  const navigate = useNavigate();
  const exclusions = repository.tagMutabilityExclusions;
  const scanSettings = useScanSettings(repository.name);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel="refresh repository" onClick={onRefresh} />
                <Button onClick={() => navigate(ecrPaths.editRepository(repository.name))}>
                  Edit
                </Button>
              </SpaceBetween>
            }
          >
            Repository details
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Repository name', value: repository.name },
            { label: 'Created at', value: formatEcrDateTime(repository.createdAt) },
            {
              label: 'Repository ARN',
              value: <CopyableValue label="Repository ARN" value={repository.arn} />,
            },
            {
              label: 'Repository URI',
              value: <CopyableValue label="Repository URI" value={repository.uri} />,
            },
            {
              label: 'Tag mutability',
              value: repository.tagMutability === 'IMMUTABLE' ? 'Immutable' : 'Mutable',
            },
            {
              label: 'Tag mutability exclusions',
              value: exclusions.length > 0 ? exclusions.join(', ') : EMPTY_VALUE,
            },
            { label: 'Encryption type', value: formatEncryptionType(repository.encryptionType) },
            {
              label: 'Scan frequency',
              value: scanSettings.data
                ? formatScanFrequency(scanSettings.data.scanFrequency)
                : EMPTY_VALUE,
            },
            ...(repository.kmsKey
              ? [
                  {
                    label: 'AWS KMS key',
                    value: <CopyableValue label="AWS KMS key" value={repository.kmsKey} />,
                  },
                ]
              : []),
          ]}
        />
      </Container>
      <ConfigurationContainer repositoryName={repository.name} />
      <PullCountsContainer repositoryName={repository.name} />
    </SpaceBetween>
  );
}
