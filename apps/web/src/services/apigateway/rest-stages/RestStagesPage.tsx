import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useDeleteRestStage, useRestStages } from '../apigateway-queries';
import type { RestStage } from '../apigateway-types';
import { useStageSelection } from '../http-api/stage-search-params';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { RestApiLayout } from '../rest-api/RestApiLayout';
import { StageDetail } from './StageDetail';

const LIST_COLUMNS = { colspan: { default: 12, m: 3 } };
const DETAIL_COLUMNS = { colspan: { default: 12, m: 9 } };

interface StageListProps {
  apiId: string;
  stages: RestStage[] | undefined;
  selectedName: string | null;
  onSelect: (stageName: string) => void;
  onDeploy: () => void;
}

function StageList({ apiId, stages, selectedName, onSelect, onDeploy }: StageListProps) {
  const navigate = useNavigate();
  const [filteringText, setFilteringText] = useState('');
  const query = filteringText.trim().toLowerCase();
  const shownStages = (stages ?? []).filter((stage) => stage.name.toLowerCase().includes(query));

  function renderContent() {
    if (!stages) return <LoadingState text="Loading stages" />;
    if (stages.length === 0) {
      return (
        <EmptyState
          title="No stages"
          description="Deploy the API to create a stage."
          action={<Button onClick={onDeploy}>Deploy API</Button>}
        />
      );
    }
    if (shownStages.length === 0) {
      return <EmptyState title="No matches" description="No stage matches the search." />;
    }
    return (
      <RadioGroup
        ariaLabel="Stages"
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
            counter={stages ? `(${stages.length})` : undefined}
            actions={
              <Button onClick={() => navigate(apigatewayPaths.restCreateStage(apiId))}>
                Create stage
              </Button>
            }
          >
            Stages
          </Header>
          <Input
            type="search"
            value={filteringText}
            placeholder="Find stages"
            ariaLabel="Find stages"
            onChange={({ detail }) => setFilteringText(detail.value)}
          />
        </SpaceBetween>
      }
    >
      {renderContent()}
    </Container>
  );
}

function StagesContent({ apiId, onDeploy }: { apiId: string; onDeploy: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stages = useRestStages(apiId);
  const deleteStage = useDeleteRestStage(apiId);
  // The dialog keeps the name: the refreshed list drops the stage before the success message
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const { stageName, selectStage } = useStageSelection();
  const selectedStage = stages.data?.find((stage) => stage.name === stageName);

  if (stages.error) {
    return (
      <ResourceErrorAlert
        error={stages.error}
        resourceLabel="stages"
        onRetry={() => void stages.refetch()}
      />
    );
  }

  function confirmDelete(name: string): void {
    deleteStage.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully deleted stage ${name}.` });
        selectStage(null);
      },
      onError: (deleteError) => reportError(deleteError, `Failed to delete stage ${name}`),
      onSettled: () => setDeletingName(null),
    });
  }

  function renderDetail() {
    if (selectedStage) {
      return (
        <StageDetail
          key={selectedStage.name}
          apiId={apiId}
          stageName={selectedStage.name}
          onDelete={() => setDeletingName(selectedStage.name)}
        />
      );
    }
    if (stageName !== null && stageName !== deletingName && stages.data) {
      return (
        <EmptyState
          title="Stage not found"
          description={`The stage ${stageName} does not exist in this API.`}
        />
      );
    }
    return (
      <Box textAlign="center" padding={{ top: 'xs' }}>
        Select a stage
      </Box>
    );
  }

  return (
    <>
      <Grid gridDefinition={[LIST_COLUMNS, DETAIL_COLUMNS]}>
        <StageList
          apiId={apiId}
          stages={stages.data}
          selectedName={selectedStage?.name ?? null}
          onSelect={selectStage}
          onDeploy={onDeploy}
        />
        {renderDetail()}
      </Grid>
      {deletingName !== null && (
        <ConfirmDeleteModal
          title="Delete stage"
          loading={deleteStage.isPending}
          onConfirm={() => confirmDelete(deletingName)}
          onDismiss={() => setDeletingName(null)}
        >
          Are you sure you want to delete the stage <b>{deletingName}</b>? Its invoke URL stops
          working. You can&apos;t undo this action.
        </ConfirmDeleteModal>
      )}
    </>
  );
}

/** Built without a capture: the stage list with the chosen stage's details and tabs. */
export function RestStagesPage() {
  const { apiId = '' } = useParams();

  return (
    <RestApiLayout apiId={apiId}>
      {({ openDeployDialog }) => <StagesContent apiId={apiId} onDeploy={openDeployDialog} />}
    </RestApiLayout>
  );
}
