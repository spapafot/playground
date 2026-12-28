import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { usePolicyTags, useSetPolicyTags } from '../safeguards-queries';
import type { BuildWorkflow, Policy } from '../safeguards-types';
import { BuildWorkflowsTable } from './BuildWorkflowsTable';

const SHOWN_HASH_LENGTH = 16;

interface PolicyDetailsTabProps {
  policy: Policy;
  builds: UseQueryResult<BuildWorkflow[], ApiError>;
}

/** The "Details" tab of a policy; its content is built without a capture. */
export function PolicyDetailsTab({ policy, builds }: PolicyDetailsTabProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Policy details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: policy.name },
            { label: 'Policy ID', value: <CopyableValue label="Policy ID" value={policy.id} /> },
            { label: 'ARN', value: <CopyableValue label="ARN" value={policy.arn} /> },
            { label: 'Description', value: policy.description ?? EMPTY_VALUE },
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
            {
              label: 'KMS key',
              value: policy.kmsKeyArn ? (
                <CopyableValue label="KMS key" value={policy.kmsKeyArn} />
              ) : (
                'AWS owned key'
              ),
            },
            { label: 'Creation time', value: formatDateTime(policy.createdAt) },
            { label: 'Last updated', value: formatDateTime(policy.updatedAt) },
          ]}
        />
      </Container>
      <BuildWorkflowsTable policyId={policy.id} builds={builds} />
      <ResourceTags
        query={usePolicyTags(policy.id)}
        mutation={useSetPolicyTags(policy.id)}
        resourceLabel="policy"
      />
    </SpaceBetween>
  );
}
