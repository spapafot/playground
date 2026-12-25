import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { apigatewayPaths } from '../apigateway-paths';
import { useDeleteHttpStage, useHttpStages } from '../apigateway-queries';
import type { HttpStage } from '../apigateway-types';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { useFormFlash } from '../../../shell/use-form-flash';
import { EditStageModal } from './EditStageModal';
import { HttpApiLayout } from './HttpApiLayout';
import { StageInvokeUrl } from './StageInvokeUrl';
import { useStageSelection } from './stage-search-params';

const LIST_COLUMNS = { colspan: { default: 12, m: 4 } };
const DETAIL_COLUMNS = { colspan: { default: 12, m: 8 } };
const DETAIL_KEY_VALUE_COLUMNS = 2;

interface StageListProps {
  apiId: string;
  apiName: string;
  stages: HttpStage[] | undefined;
  selectedName: string | null;
  onSelect: (stageName: string) => void;
}

function StageList({ apiId, apiName, stages, selectedName, onSelect }: StageListProps) {
  const navigate = useNavigate();
  const [filteringText, setFilteringText] = useState('');
  const title = `Stages for ${apiName}`;
  const query = filteringText.trim().toLowerCase();
  const shownStages = (stages ?? []).filter((stage) => stage.name.toLowerCase().includes(query));

  function renderContent() {
    if (!stages) return <LoadingState text="Loading stages" />;
    if (stages.length === 0) {
      return <EmptyState title="No stages" description="Create a stage to deploy the API." />;
    }
    if (shownStages.length === 0) {
      return <EmptyState title="No matches" description="No stage matches the search." />;
    }
    return (
      <RadioGroup
        ariaLabel={title}
        value={selectedName}
        items={shownStages.map((stage) => ({ value: stage.name, label: stage.name }))}
        onChange={({ detail }) => onSelect(detail.value)}
      />
    );
  }

  return (
    <Container
      header={
        <SpaceBetween size="xs">
          <Header
            variant="h2"
            actions={
              <Button onClick={() => navigate(apigatewayPaths.httpCreateStage(apiId))}>
                Create
              </Button>
            }
          >
            {title}
          </Header>
          <Input
            type="search"
            value={filteringText}
            placeholder="Search"
            ariaLabel="Search"
            onChange={({ detail }) => setFilteringText(detail.value)}
          />
        </SpaceBetween>
      }
    >
      {renderContent()}
    </Container>
  );
}

/** Built without a capture: the console's stage panel was not captured. */
function StageDetails({
  apiId,
  stage,
  onDelete,
}: {
  apiId: string;
  stage: HttpStage;
  onDelete: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={onDelete}>Delete</Button>
                <Button onClick={() => setIsEditing(true)}>Edit</Button>
              </SpaceBetween>
            }
          >
            Stage details
          </Header>
        }
      >
        <KeyValuePairs
          columns={DETAIL_KEY_VALUE_COLUMNS}
          items={[
            { label: 'Stage name', value: stage.name },
            { label: 'Invoke URL', value: <StageInvokeUrl stage={stage} /> },
            { label: 'Auto-deploy', value: stage.autoDeploy ? 'Enabled' : 'Disabled' },
            { label: 'Attached deployment', value: stage.deploymentId ?? EMPTY_VALUE },
            { label: 'Created', value: formatDateTime(stage.createdDate) },
            { label: 'Last updated', value: formatDateTime(stage.lastUpdatedDate) },
            { label: 'Description', value: stage.description ?? EMPTY_VALUE },
            {
              label: 'Deployment status',
              value: stage.lastDeploymentStatusMessage ?? EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      {isEditing && (
        <EditStageModal apiId={apiId} stage={stage} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}

/** Captured with the stage list and no stage chosen; the stage panel is built without one. */
export function HttpStagesPage() {
  const apiId = useParams().apiId ?? '';
  const flash = useFormFlash('apigateway-http-api-stage-details');
  const stages = useHttpStages(apiId);
  const deleteStage = useDeleteHttpStage(apiId);
  // The dialog keeps the name: the refreshed list can drop the stage and its details panel first
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const { stageName, selectStage } = useStageSelection();
  const selectedStage = stages.data?.find((stage) => stage.name === stageName);

  function confirmDelete(name: string): void {
    deleteStage.mutate(name, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully deleted stage ${name}.`);
        selectStage(null);
      },
      onError: (error) => flash.reportFailure(error, `Failed to delete stage ${name}`),
      onSettled: () => setDeletingName(null),
    });
  }

  return (
    <HttpApiLayout
      apiId={apiId}
      title="Stages"
      stageControl={{
        kind: 'select',
        stageName: selectedStage?.name ?? null,
        onSelect: selectStage,
      }}
    >
      {(api) =>
        stages.error ? (
          <ResourceErrorAlert
            error={stages.error}
            resourceLabel="stages"
            onRetry={() => void stages.refetch()}
          />
        ) : (
          <>
            <Grid gridDefinition={[LIST_COLUMNS, DETAIL_COLUMNS]}>
              <StageList
                apiId={apiId}
                apiName={api?.name ?? apiId}
                stages={stages.data}
                selectedName={selectedStage?.name ?? null}
                onSelect={selectStage}
              />
              {selectedStage ? (
                <StageDetails
                  key={selectedStage.name}
                  apiId={apiId}
                  stage={selectedStage}
                  onDelete={() => setDeletingName(selectedStage.name)}
                />
              ) : (
                <Box textAlign="center" padding={{ top: 'xs' }}>
                  Select a stage
                </Box>
              )}
            </Grid>
            {deletingName !== null && (
              <ConfirmDeleteModal
                title="Delete stage"
                loading={deleteStage.isPending}
                onConfirm={() => confirmDelete(deletingName)}
                onDismiss={() => setDeletingName(null)}
              >
                Are you sure you want to delete the stage <b>{deletingName}</b>? Its invoke URL
                stops answering.
              </ConfirmDeleteModal>
            )}
          </>
        )
      }
    </HttpApiLayout>
  );
}
