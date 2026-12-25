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
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { EditDescriptionModal } from '../components/EditDescriptionModal';
import { ResourceTags } from '../components/ResourceTags';
import { StatusCell } from '../tools/components/StatusCell';
import { isSettling } from '../tools/tools-format';
import { AssociatedGatewaysTable } from './AssociatedGatewaysTable';
import { DeletePolicyEngineModal } from './DeletePolicyEngineModal';
import { PoliciesTable } from './PoliciesTable';
import { DESCRIPTION_CONSTRAINT, MAX_DESCRIPTION_LENGTH } from './policy-form';
import { NO_CHANGE_WHILE_SETTLING } from './policy-format';
import { policyPaths } from './policy-paths';
import { policyKeys, usePolicyEngine, useUpdatePolicyEngine } from './policy-queries';
import type { PolicyEngine } from './policy-types';
import { PolicyEngineNotFound } from './PolicyEngineNotFound';
import { PolicyLimitation } from './PolicyLimitation';

function EngineDetails({ engine }: { engine: PolicyEngine }) {
  return (
    <Container header={<Header variant="h2">Policy engine details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Policy engine ID', value: engine.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={engine.arn} /> },
          { label: 'Status', value: <StatusCell status={engine.status} /> },
          { label: 'Description', value: engine.description ?? EMPTY_VALUE },
          { label: 'KMS key', value: engine.encryptionKeyArn ?? 'AWS managed key' },
          { label: 'Created date', value: formatDateTime(engine.createdAt) },
          { label: 'Last updated date', value: formatDateTime(engine.updatedAt) },
        ]}
      />
    </Container>
  );
}

function EditEngineModal({ engine, onDismiss }: { engine: PolicyEngine; onDismiss: () => void }) {
  return (
    <EditDescriptionModal
      resourceType="policy engine"
      resource={engine}
      queryKey={policyKeys.engine(engine.id)}
      saving={useUpdatePolicyEngine(engine.id)}
      maxLength={MAX_DESCRIPTION_LENGTH}
      constraintText={DESCRIPTION_CONSTRAINT}
      onDismiss={onDismiss}
    />
  );
}

/** Built without a capture: the policy engine, its policies and the gateways that use it. */
export function PolicyEngineDetailsPage() {
  const { policyEngineId = '' } = useParams();
  const navigate = useNavigate();
  const { data: engine, error, refetch } = usePolicyEngine(policyEngineId);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const isBusy = engine !== undefined && isSettling(engine.status);
  const buttonState = {
    disabled: !engine || isBusy,
    disabledReason: isBusy ? NO_CHANGE_WHILE_SETTLING : undefined,
  };

  if (isNotFound(error)) return <PolicyEngineNotFound id={policyEngineId} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="policy engine"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!engine) return <LoadingState text="Loading policy engine" />;
    return (
      <SpaceBetween size="l">
        <PolicyLimitation />
        {engine.statusReasons.length > 0 && (
          <Alert type="warning" header="Status reasons">
            {engine.statusReasons.join(' ')}
          </Alert>
        )}
        <EngineDetails engine={engine} />
        <PoliciesTable engine={engine} />
        <AssociatedGatewaysTable engine={engine} />
        <ResourceTags arn={engine.arn} resourceType="policy engine" />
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
              <Button {...buttonState} onClick={() => setDialog('delete')}>
                Delete
              </Button>
              <Button {...buttonState} onClick={() => setDialog('edit')}>
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {engine?.name ?? policyEngineId}
        </Header>
      }
    >
      {renderContent()}
      {dialog === 'edit' && engine && (
        <EditEngineModal engine={engine} onDismiss={() => setDialog(null)} />
      )}
      {dialog === 'delete' && engine && (
        <DeletePolicyEngineModal
          engine={engine}
          onDismiss={() => setDialog(null)}
          onDeleted={() => navigate(policyPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
