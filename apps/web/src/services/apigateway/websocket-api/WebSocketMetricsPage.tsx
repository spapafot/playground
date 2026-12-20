import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { findShownStage, useStageSelection } from '../http-api/stage-search-params';
import { ApiStageMetricsCharts, type StageMetricChart } from '../http-metrics/StageMetricsCharts';
import { WebSocketApiLayout } from './WebSocketApiLayout';
import { useWebSocketStages, webSocketStageMetricsSource } from './websocket-queries';

/** The WebSocket graphs of the console's API dashboard that the emulator publishes. */
const WEBSOCKET_CHARTS: readonly StageMetricChart[] = [
  { id: 'messageCount', title: 'Message count (sum)', unit: 'Count' },
  { id: 'integrationLatency', title: 'Integration latency (average)', unit: 'Milliseconds' },
  { id: 'clientError', title: 'Client errors (sum)', unit: 'Count' },
  { id: 'executionError', title: 'Execution errors (sum)', unit: 'Count' },
  { id: 'integrationError', title: 'Integration errors (sum)', unit: 'Count' },
];

/** Built without a capture: the AWS/ApiGateway graphs of one stage, chosen in the URL. */
export function WebSocketMetricsPage() {
  const apiId = useParams().apiId ?? '';
  const stages = useWebSocketStages(apiId);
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
    if (stages.data.length === 0) {
      return (
        <Container>
          <EmptyState title="No stages" description="Create a stage to see its metrics." />
        </Container>
      );
    }
    const options = stages.data.map((item) => ({ value: item.name, label: item.name }));
    return (
      <SpaceBetween size="l">
        <FormField label="Stage">
          <Select
            selectedOption={stage ? { value: stage.name, label: stage.name } : null}
            options={options}
            placeholder="Choose a stage"
            ariaLabel="Stage"
            onChange={({ detail }) => selection.selectStage(detail.selectedOption.value ?? null)}
          />
        </FormField>
        {stage ? (
          <ApiStageMetricsCharts
            key={stage.name}
            source={webSocketStageMetricsSource(apiId, stage.name)}
            charts={WEBSOCKET_CHARTS}
            description="Connections and messages of the stage. A connection counts as a $connect message. Times are in UTC."
          />
        ) : (
          <Container>
            <EmptyState
              title="Stage not found"
              description={`The stage ${selection.stageName ?? ''} does not exist in this API.`}
            />
          </Container>
        )}
      </SpaceBetween>
    );
  }

  return <WebSocketApiLayout apiId={apiId}>{renderContent}</WebSocketApiLayout>;
}
