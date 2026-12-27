import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { guardrailStatus } from '../safeguards-format';
import { safeguardsPaths } from '../safeguards-paths';
import { useGuardrail, useGuardrailTags, useSetGuardrailTags } from '../safeguards-queries';
import type { Guardrail } from '../safeguards-types';
import { DeleteGuardrailModal } from './DeleteGuardrailModal';
import { DEFAULT_KEY, NOT_ENABLED } from './guardrail-tiers';
import { GuardrailPolicySections } from './GuardrailPolicySections';
import { GuardrailTestPanel } from './GuardrailTestPanel';
import { GuardrailVersionsTable } from './GuardrailVersionsTable';
import { isMissingResource } from '../../bedrock-errors';

function GuardrailOverview({ guardrail }: { guardrail: Guardrail }) {
  const status = guardrailStatus(guardrail.status);
  return (
    <Container header={<Header variant="h2">Guardrail overview</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: guardrail.name },
          {
            label: 'Status',
            value: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>,
          },
          { label: 'ID', value: <CopyableValue label="ID" value={guardrail.id} /> },
          { label: 'ARN', value: <CopyableValue label="ARN" value={guardrail.arn} /> },
          { label: 'Description', value: guardrail.description ?? EMPTY_VALUE },
          { label: 'Messaging for blocked prompts', value: guardrail.blockedInputMessaging },
          { label: 'Messaging for blocked responses', value: guardrail.blockedOutputsMessaging },
          {
            label: 'Cross-Region inference',
            value: guardrail.tiers.guardrailProfileId ?? NOT_ENABLED,
          },
          { label: 'KMS key', value: guardrail.kmsKeyArn ?? DEFAULT_KEY },
          { label: 'Creation time', value: formatDateTime(guardrail.createdAt) },
          { label: 'Last updated', value: formatDateTime(guardrail.updatedAt) },
        ]}
      />
    </Container>
  );
}

function GuardrailTags({ guardrailId }: { guardrailId: string }) {
  return (
    <ResourceTags
      query={useGuardrailTags(guardrailId)}
      mutation={useSetGuardrailTags(guardrailId)}
      resourceLabel="guardrail"
    />
  );
}

/** Guardrail details, built without a capture (docs/screens/bedrock-safeguards.md). */
export function GuardrailDetailsPage() {
  const { guardrailId = '' } = useParams();
  const navigate = useNavigate();
  const { data: guardrail, error, isPending, refetch } = useGuardrail(guardrailId);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Guardrail not found"
        message={`No guardrail has the ID ${guardrailId}.`}
        backHref={safeguardsPaths.guardrails}
        backText="View guardrails"
      />
    );
  }

  function editStep(step: number): void {
    navigate(`${safeguardsPaths.editGuardrail(guardrailId)}?step=${step}`);
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="guardrail"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !guardrail) return <LoadingState text="Loading guardrail" />;
    return (
      <SpaceBetween size="l">
        {guardrail.statusReasons.length > 0 && (
          <Alert type="error" header="The guardrail reported problems">
            {guardrail.statusReasons.join(' ')}
          </Alert>
        )}
        <GuardrailOverview guardrail={guardrail} />
        <GuardrailTestPanel guardrail={guardrail} />
        <GuardrailPolicySections policies={guardrail} onEdit={editStep} />
        <GuardrailVersionsTable guardrailId={guardrail.id} guardrailName={guardrail.name} />
        <GuardrailTags guardrailId={guardrail.id} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            guardrail && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(safeguardsPaths.editGuardrail(guardrail.id))}
                >
                  Edit
                </Button>
              </SpaceBetween>
            )
          }
        >
          {guardrail?.name ?? guardrailId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && guardrail && (
        <DeleteGuardrailModal
          guardrail={guardrail}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(safeguardsPaths.guardrails)}
        />
      )}
    </ContentLayout>
  );
}
