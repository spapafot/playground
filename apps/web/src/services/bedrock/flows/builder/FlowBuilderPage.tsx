import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { isMissingResource } from '../../bedrock-errors';
import { flowPaths } from '../flow-paths';
import { useFlow } from '../flow-queries';
import type { Flow } from '../flow-types';
import { type BuilderLayout, FlowBuilderForm } from './FlowBuilderForm';
import { useFlowTest } from './use-flow-test';

interface SavedState {
  flow: Flow;
  /** Changes with every save, so that the form starts again. */
  count: number;
  layout: BuilderLayout | null;
}

function FlowBuilder({ flow }: { flow: Flow }) {
  const test = useFlowTest(flow.id);
  // The form starts again from what it saved, and never from a refetch
  const [saved, setSaved] = useState<SavedState>({ flow, count: 0, layout: null });
  return (
    <FlowBuilderForm
      key={saved.count}
      opened={saved.flow}
      flow={flow}
      test={test}
      layout={saved.layout}
      onSaved={(savedFlow, layout) =>
        setSaved(({ count }) => ({ flow: savedFlow, count: count + 1, layout }))
      }
    />
  );
}

/** The flow builder: the nodes and connections in a form or as JSON, without the console's canvas. */
export function FlowBuilderPage() {
  const { flowId = '' } = useParams();
  const query = useFlow(flowId);
  const { error, refetch } = query;
  const flow = freshData(query);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Flow not found"
        message={`No flow has the ID ${flowId}.`}
        backHref={flowPaths.list}
        backText="View flows"
      />
    );
  }
  if (flow) return <FlowBuilder flow={flow} />;
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="flow" onRetry={() => void refetch()} />;
  }
  return <LoadingState text="Loading flow" />;
}
