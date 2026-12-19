import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpStages } from '../apigateway-queries';
import type { HttpStage } from '../apigateway-types';
import { HttpApiLayout } from '../http-api/HttpApiLayout';
import { findShownStage, useStageSelection } from '../http-api/stage-search-params';
import { logGroupNameFromArn } from './access-log-model';
import { EditAccessLogModal } from './EditAccessLogModal';

const PAGE_NAME = 'Logging';

function LogDestination({ arn }: { arn: string }) {
  const name = logGroupNameFromArn(arn);
  if (name === null) return <>{arn}</>;
  return <RouterLink href={apigatewayPaths.logGroup(name)}>{name}</RouterLink>;
}

function AccessLogging({ apiId, stage }: { apiId: string; stage: HttpStage }) {
  const [isEditing, setIsEditing] = useState(false);
  const { accessLog } = stage;

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="API Gateway writes one line for each request to the stage to a CloudWatch Logs log group."
            actions={
              <Button ariaLabel="Edit access logging" onClick={() => setIsEditing(true)}>
                Edit
              </Button>
            }
          >
            Access logging
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Access logging', value: accessLog ? 'On' : 'Off' },
            {
              label: 'Log destination',
              value: accessLog ? <LogDestination arn={accessLog.destinationArn} /> : EMPTY_VALUE,
            },
            {
              label: 'Log format',
              value: accessLog ? <Box variant="code">{accessLog.format}</Box> : EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      {isEditing && (
        <EditAccessLogModal apiId={apiId} stage={stage} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}

/** Built without a capture: the console's access log settings for the chosen stage. */
export function HttpLoggingPage() {
  const apiId = useParams().apiId ?? '';
  const stages = useHttpStages(apiId);
  const selection = useStageSelection();
  const stage = stages.data ? findShownStage(stages.data, selection.stageName) : undefined;

  function renderContent() {
    if (stages.error) {
      return (
        <ResourceErrorAlert
          error={stages.error}
          resourceLabel="stages"
          onRetry={() => void stages.refetch()}
        />
      );
    }
    if (!stages.data) return <LoadingState text="Loading stages" />;
    if (!stage) {
      return (
        <Container>
          {stages.data.length === 0 ? (
            <EmptyState title="No stages" description="Create a stage to configure its logging." />
          ) : (
            <EmptyState
              title="Stage not found"
              description={`The stage ${selection.stageName ?? ''} does not exist in this API.`}
            />
          )}
        </Container>
      );
    }
    return <AccessLogging key={stage.name} apiId={apiId} stage={stage} />;
  }

  return (
    <HttpApiLayout
      apiId={apiId}
      title={stage ? `${PAGE_NAME} for ${stage.name} stage` : PAGE_NAME}
      stageControl={{
        kind: 'select',
        stageName: stage?.name ?? null,
        onSelect: selection.selectStage,
      }}
    >
      {renderContent}
    </HttpApiLayout>
  );
}
