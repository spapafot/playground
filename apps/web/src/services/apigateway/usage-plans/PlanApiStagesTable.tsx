import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { ApiStageFields } from './ApiStageSelects';
import { useAddApiStage, useRemoveApiStage } from './usage-plans-queries';
import type { UsagePlan, UsagePlanStage } from './usage-plans-types';

type OpenModal = { kind: 'add' } | { kind: 'remove'; apiStage: UsagePlanStage } | null;

function stageKey(apiStage: { apiId: string; stage: string }): string {
  return `${apiStage.apiId}:${apiStage.stage}`;
}

function stageLabel(apiStage: UsagePlanStage): string {
  return `${apiStage.apiName ?? apiStage.apiId} (${apiStage.stage})`;
}

function AddApiStageModal({ plan, onDismiss }: { plan: UsagePlan; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const add = useAddApiStage(plan.id);
  const [apiStage, setApiStage] = useState<{ apiId: string | null; stage: string | null }>({
    apiId: null,
    stage: null,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isTaken = plan.apiStages.some(
    (current) => current.apiId === apiStage.apiId && current.stage === apiStage.stage,
  );
  const apiError = !apiStage.apiId ? 'Choose an API.' : undefined;
  const stageError = !apiStage.stage
    ? 'Choose a stage.'
    : isTaken
      ? 'The plan has this API stage already.'
      : undefined;

  function save(): void {
    setHasSubmitted(true);
    if (!apiStage.apiId || !apiStage.stage || apiError || stageError) return;
    const added = { apiId: apiStage.apiId, stage: apiStage.stage };
    add.mutate(added, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully added stage ${added.stage} to usage plan ${plan.name}.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to add the API stage'),
    });
  }

  return (
    <Modal
      visible
      header="Add API stage"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={add.isPending} onClick={save}>
              Add API stage
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <ApiStageFields
        apiId={apiStage.apiId}
        stage={apiStage.stage}
        apiError={hasSubmitted ? apiError : undefined}
        stageError={hasSubmitted && !apiError ? stageError : undefined}
        includeWebSocketApis
        onChange={setApiStage}
      />
    </Modal>
  );
}

function RemoveApiStageModal({
  plan,
  apiStage,
  onDismiss,
}: {
  plan: UsagePlan;
  apiStage: UsagePlanStage;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const remove = useRemoveApiStage(plan.id);

  function confirm(): void {
    remove.mutate(
      { apiId: apiStage.apiId, stage: apiStage.stage },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully removed ${stageLabel(apiStage)} from usage plan ${plan.name}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to remove the API stage'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Remove API stage"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={remove.isPending} onClick={confirm}>
              Remove
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Remove {stageLabel(apiStage)} from usage plan {plan.name}? The plan&apos;s API keys no longer
      reach this stage.
    </Modal>
  );
}

/** The stages of an API, where its link goes. */
function stagesPathOf(apiStage: UsagePlanStage): string {
  return apiStage.apiProtocol === 'WEBSOCKET'
    ? apigatewayPaths.webSocketStages(apiStage.apiId)
    : apigatewayPaths.restStages(apiStage.apiId);
}

/** The plan's REST and WebSocket API stages, with Add API stage and Remove. */
export function PlanApiStagesTable({ plan }: { plan: UsagePlan }) {
  const navigate = useNavigate();
  const [modal, setModal] = useState<OpenModal>(null);
  const query = {
    data: plan.apiStages,
    error: null,
    isPending: false,
    isFetching: false,
    refetch: () => Promise.resolve(),
  };

  return (
    <>
      <ResourceTable<UsagePlanStage>
        title="API stages"
        variant="container"
        query={query}
        isSelectable
        getKey={stageKey}
        getName={stageLabel}
        getSearchTexts={(apiStage) => [apiStage.apiName ?? '', apiStage.apiId, apiStage.stage]}
        columnDefinitions={[
          {
            id: 'api',
            header: 'API',
            cell: (apiStage) =>
              apiStage.apiName ? (
                <Link
                  href={stagesPathOf(apiStage)}
                  onFollow={(event) => {
                    event.preventDefault();
                    navigate(stagesPathOf(apiStage));
                  }}
                >
                  {apiStage.apiName}
                </Link>
              ) : (
                apiStage.apiId
              ),
            isRowHeader: true,
          },
          { id: 'apiId', header: 'API ID', cell: (apiStage) => apiStage.apiId },
          { id: 'stage', header: 'Stage', cell: (apiStage) => apiStage.stage },
        ]}
        emptyTitle="No API stages"
        emptyDescription="Add a REST or WebSocket API stage to let the plan's keys call it."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Remove API stage"
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'remove', apiStage: selected })}
            >
              Remove
            </Button>
            <Button onClick={() => setModal({ kind: 'add' })}>Add API stage</Button>
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'add' && <AddApiStageModal plan={plan} onDismiss={() => setModal(null)} />}
      {modal?.kind === 'remove' && (
        <RemoveApiStageModal
          plan={plan}
          apiStage={modal.apiStage}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}
