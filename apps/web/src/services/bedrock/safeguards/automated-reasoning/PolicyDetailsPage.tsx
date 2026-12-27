import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { safeguardsPaths } from '../safeguards-paths';
import {
  policyKeys,
  useBuildWorkflows,
  usePolicy,
  usePolicyTags,
  useSetPolicyTags,
} from '../safeguards-queries';
import type { Policy } from '../safeguards-types';
import { BuildWorkflowsTable } from './BuildWorkflowsTable';
import { DeletePolicyModal } from './DeletePolicyModal';
import { policyBuildsOf, useUnbuiltDefinition } from './policy-builds';
import { PolicyDefinitionSection } from './PolicyDefinitionSection';
import { PolicyVersionsTable } from './PolicyVersionsTable';
import { UnbuiltDefinitionAlert } from './UnbuiltDefinitionAlert';
import { isMissingResource } from '../../bedrock-errors';

function PolicyOverview({ policy }: { policy: Policy }) {
  return (
    <Container header={<Header variant="h2">Policy overview</Header>}>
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
                {`${policy.definitionHash.slice(0, 16)}...`}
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
  );
}

function PolicyTags({ policyId }: { policyId: string }) {
  return (
    <ResourceTags
      query={usePolicyTags(policyId)}
      mutation={useSetPolicyTags(policyId)}
      resourceLabel="policy"
    />
  );
}

/** Policy details, built without a capture (docs/screens/bedrock-safeguards.md). */
export function PolicyDetailsPage() {
  const { policyId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: policy, error, isPending, refetch } = usePolicy(policyId);
  const builds = useBuildWorkflows(policyId);
  const [isDeleting, setIsDeleting] = useState(false);
  const { running } = policyBuildsOf(builds.data ?? []);
  const endedCount = builds.data && builds.data.length - running.length;
  const unbuilt = useUnbuiltDefinition(policyId, builds.data);
  const lastEndedCount = useRef(endedCount);

  // A finished build can change the definition and its hash, also while another one still runs
  useEffect(() => {
    const last = lastEndedCount.current;
    lastEndedCount.current = endedCount;
    if (last === undefined || endedCount === undefined || endedCount <= last) return;
    void queryClient.invalidateQueries({ queryKey: policyKeys.policy(policyId) });
  }, [endedCount, policyId, queryClient]);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Policy not found"
        message={`No Automated Reasoning policy has the ID ${policyId}.`}
        backHref={safeguardsPaths.policies}
        backText="View policies"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !policy) return <LoadingState text="Loading policy" />;
    return (
      <SpaceBetween size="l">
        {unbuilt && (
          <UnbuiltDefinitionAlert
            policyId={policy.id}
            unbuilt={unbuilt}
            isBuildRunning={running.length > 0}
          />
        )}
        <PolicyOverview policy={policy} />
        <BuildWorkflowsTable policyId={policy.id} builds={builds} />
        <PolicyDefinitionSection policy={policy} />
        <PolicyVersionsTable policy={policy} />
        <PolicyTags policyId={policy.id} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            policy && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button onClick={() => navigate(safeguardsPaths.policyTests(policy.id))}>
                  View tests
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(safeguardsPaths.editPolicy(policy.id))}
                >
                  Edit
                </Button>
              </SpaceBetween>
            )
          }
        >
          {policy?.name ?? policyId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && policy && (
        <DeletePolicyModal
          policy={policy}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(safeguardsPaths.policies)}
        />
      )}
    </ContentLayout>
  );
}
