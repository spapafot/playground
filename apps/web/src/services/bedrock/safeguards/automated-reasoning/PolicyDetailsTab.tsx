import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { safeguardsPaths } from '../safeguards-paths';
import { usePolicyTags, useSetPolicyTags } from '../safeguards-queries';
import type { BuildWorkflow, Policy } from '../safeguards-types';
import { BuildWorkflowsTable } from './BuildWorkflowsTable';

const SHOWN_HASH_LENGTH = 16;

interface PolicyDetailsTabProps {
  policy: Policy;
  builds: UseQueryResult<BuildWorkflow[], ApiError>;
  onDelete: () => void;
}

/** The "Details" tab of a policy. The definition hash and the builds are Playground's own. */
export function PolicyDetailsTab({ policy, builds, onDelete }: PolicyDetailsTabProps) {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={onDelete}>Delete policy</Button>
                <Button onClick={() => navigate(safeguardsPaths.editPolicy(policy.id))}>
                  Edit details
                </Button>
              </SpaceBetween>
            }
          >
            Policy details
          </Header>
        }
      >
        <ColumnLayout columns={2} variant="text-grid">
          <KeyValuePairs
            items={[
              { label: 'Policy ID', value: policy.id },
              {
                label: 'KMS Key',
                value: policy.kmsKeyArn ? (
                  <CopyableValue label="KMS Key" value={policy.kmsKeyArn} />
                ) : (
                  EMPTY_VALUE
                ),
              },
              {
                label: 'Policy ARN',
                value: <CopyableValue label="Policy ARN" value={policy.arn} />,
              },
            ]}
          />
          <KeyValuePairs
            items={[
              { label: 'Description', value: policy.description ?? EMPTY_VALUE },
              { label: 'Last updated', value: formatDateTime(policy.updatedAt) },
              { label: 'Created', value: formatDateTime(policy.createdAt) },
              {
                label: 'Definition hash',
                value: policy.definitionHash ? (
                  <CopyableValue label="Definition hash" value={policy.definitionHash}>
                    {`${policy.definitionHash.slice(0, SHOWN_HASH_LENGTH)}...`}
                  </CopyableValue>
                ) : (
                  EMPTY_VALUE
                ),
              },
            ]}
          />
        </ColumnLayout>
      </Container>
      <ResourceTags
        query={usePolicyTags(policy.id)}
        mutation={useSetPolicyTags(policy.id)}
        emptyDescription="No tags associated with the resource."
        resourceLabel="policy"
      />
      <BuildWorkflowsTable policyId={policy.id} builds={builds} />
    </SpaceBetween>
  );
}
