import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { useDeleteCanary, useDeployToCanary, usePromoteCanary } from './rest-stages-queries';
import type { CanarySettings, RestStageDetail } from './rest-stages-types';
import { toVariableRows, type VariableRow } from './stage-form-model';

const FULL_PERCENT = 100;
const DETAIL_COLUMNS = 3;

type OpenModal = 'deploy' | 'promote' | 'delete' | null;

function OverridesTable({ canary }: { canary: CanarySettings }) {
  const rows = toVariableRows(canary.stageVariableOverrides);
  return (
    <Table<VariableRow>
      items={rows}
      trackBy="name"
      variant="embedded"
      ariaLabels={{ tableLabel: 'Stage variable overrides' }}
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (row) => row.name, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (row) => row.value },
      ]}
      header={
        <Header variant="h3" counter={`(${rows.length})`}>
          Stage variable overrides
        </Header>
      }
      empty={
        <EmptyState title="No overrides" description="The canary uses the stage's own variables." />
      }
    />
  );
}

/** Built without a capture: the stage's canary, with deploy, promote and delete. */
export function CanaryTab({ apiId, stage }: { apiId: string; stage: RestStageDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deploy = useDeployToCanary(apiId, stage.name);
  const promote = usePromoteCanary(apiId, stage.name);
  const remove = useDeleteCanary(apiId, stage.name);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [description, setDescription] = useState('');
  const canaryHref = apigatewayPaths.restStageCanary(apiId, stage.name);
  const { canary } = stage;

  if (!canary) {
    return (
      <Container header={<Header variant="h2">Canary</Header>}>
        <Box textAlign="center" color="inherit">
          <SpaceBetween size="s">
            <Box variant="p" color="text-body-secondary">
              This stage has no canary. A canary sends a share of the stage&apos;s requests to a
              newer deployment, so you can try it before the whole stage serves it.
            </Box>
            <Button onClick={() => navigate(canaryHref)}>Create canary</Button>
          </SpaceBetween>
        </Box>
      </Container>
    );
  }

  function closeAfter(message: string, failure: string) {
    return {
      onSuccess: () => notify({ type: 'success' as const, content: message }),
      onError: (error: Parameters<typeof reportError>[0]) => reportError(error, failure),
      onSettled: () => setOpenModal(null),
    };
  }

  function deployToCanary(): void {
    deploy.mutate(description.trim(), {
      onSuccess: ({ deploymentId }) =>
        notify({
          type: 'success',
          content: `Successfully deployed to the canary of stage ${stage.name} (deployment ${deploymentId}).`,
        }),
      onError: (error) => reportError(error, `Failed to deploy to the canary of ${stage.name}`),
      onSettled: () => {
        setOpenModal(null);
        setDescription('');
      },
    });
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setOpenModal('delete')}>Delete canary</Button>
                <Button onClick={() => setOpenModal('promote')}>Promote canary</Button>
                <Button onClick={() => setOpenModal('deploy')}>Deploy to canary</Button>
                <Button onClick={() => navigate(canaryHref)}>Edit</Button>
              </SpaceBetween>
            }
          >
            Canary settings
          </Header>
        }
      >
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              { label: 'Requests to the canary', value: `${canary.percentTraffic}%` },
              {
                label: 'Requests to the stage',
                value: `${FULL_PERCENT - canary.percentTraffic}%`,
              },
              { label: 'Canary deployment', value: canary.deploymentId ?? EMPTY_VALUE },
            ]}
          />
          <OverridesTable canary={canary} />
        </SpaceBetween>
      </Container>
      {openModal === 'deploy' && (
        <ConfirmActionModal
          title="Deploy to canary"
          confirmLabel="Deploy to canary"
          loading={deploy.isPending}
          onConfirm={deployToCanary}
          onDismiss={() => setOpenModal(null)}
        >
          <SpaceBetween size="m">
            <Box variant="p">
              The latest changes of the API go to the canary of stage <b>{stage.name}</b>. The stage
              keeps serving its own deployment to the other requests.
            </Box>
            <FormField
              label={
                <>
                  Deployment description - <i>optional</i>
                </>
              }
            >
              <Textarea
                value={description}
                ariaLabel="Deployment description"
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        </ConfirmActionModal>
      )}
      {openModal === 'promote' && (
        <ConfirmActionModal
          title="Promote canary"
          confirmLabel="Promote canary"
          loading={promote.isPending}
          onConfirm={() =>
            promote.mutate(
              undefined,
              closeAfter(
                `Successfully promoted the canary of stage ${stage.name}.`,
                `Failed to promote the canary of ${stage.name}`,
              ),
            )
          }
          onDismiss={() => setOpenModal(null)}
        >
          Stage <b>{stage.name}</b> will serve the canary&apos;s deployment to every request, its
          stage variables take the canary&apos;s overrides, and the canary is deleted.
        </ConfirmActionModal>
      )}
      {openModal === 'delete' && (
        <ConfirmDeleteModal
          title="Delete canary"
          loading={remove.isPending}
          onConfirm={() =>
            remove.mutate(
              undefined,
              closeAfter(
                `Successfully deleted the canary of stage ${stage.name}.`,
                `Failed to delete the canary of ${stage.name}`,
              ),
            )
          }
          onDismiss={() => setOpenModal(null)}
        >
          Are you sure you want to delete the canary of stage <b>{stage.name}</b>? Every request
          goes to the stage&apos;s own deployment again.
        </ConfirmDeleteModal>
      )}
    </>
  );
}
