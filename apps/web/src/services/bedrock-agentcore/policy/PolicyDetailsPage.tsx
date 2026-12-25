import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../tools/components/StatusCell';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { formatEnforcementMode } from './policy-format';
import { policyPaths } from './policy-paths';
import { useDeletePolicy, usePolicy } from './policy-queries';
import type { Policy } from './policy-types';
import { PolicyLimitation } from './PolicyLimitation';
import { PolicyNotFound } from './PolicyNotFound';

function PolicyDetails({ policy }: { policy: Policy }) {
  return (
    <SpaceBetween size="l">
      <PolicyLimitation />
      {policy.statusReasons.length > 0 && (
        <Alert type="warning" header="Status reasons">
          {policy.statusReasons.join(' ')}
        </Alert>
      )}
      <Container header={<Header variant="h2">Policy details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Policy ID', value: policy.id },
            { label: 'ARN', value: <CopyableValue label="ARN" value={policy.arn} /> },
            { label: 'Status', value: <StatusCell status={policy.status} /> },
            { label: 'Enforcement mode', value: formatEnforcementMode(policy.enforcementMode) },
            { label: 'Description', value: policy.description ?? EMPTY_VALUE },
            { label: 'Created date', value: formatDateTime(policy.createdAt) },
            { label: 'Last updated date', value: formatDateTime(policy.updatedAt) },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Policy statement</Header>}>
        {policy.statement === null ? (
          EMPTY_VALUE
        ) : (
          <JsonBlock text={policy.statement} label="Policy statement" showCopyButton />
        )}
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. */
export function PolicyDetailsPage() {
  const { policyEngineId = '', policyId = '' } = useParams();
  const navigate = useNavigate();
  const { data: policy, error, refetch } = usePolicy(policyEngineId, policyId);
  const deletePolicy = useDeletePolicy(policyEngineId);
  const [isDeleting, setIsDeleting] = useState(false);
  const isBusy = policy !== undefined && isSettling(policy.status);
  const buttonState = {
    disabled: !policy || isBusy,
    disabledReason: isBusy ? NO_CHANGE_WHILE_SETTLING : undefined,
  };

  if (isNotFound(error)) return <PolicyNotFound engineId={policyEngineId} policyId={policyId} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button {...buttonState} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button
                {...buttonState}
                onClick={() => navigate(policyPaths.editPolicy(policyEngineId, policyId))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {policy?.name ?? policyId}
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
      )}
      {!error && !policy && <LoadingState text="Loading policy" />}
      {policy && <PolicyDetails policy={policy} />}
      {isDeleting && policy && (
        <DeleteResourceModal
          resourceType="policy"
          name={policy.name}
          deletion={deletePolicy}
          variables={policy.id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(policyPaths.engine(policyEngineId))}
        />
      )}
    </ContentLayout>
  );
}
