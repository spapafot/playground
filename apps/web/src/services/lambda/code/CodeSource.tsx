import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DEFAULT_TEST_EVENT } from '../lambda-format';
import { useDeployCode, useFunctionCode, useInvokeFunction } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import { editorTestBlockedReason } from '../test-tab/test-limits';
import { useTestEvents } from '../test-events';
import { CodeWorkspace, type CodeActions } from './CodeWorkspace';
import { formatExecutionOutput } from './execution-output';
import { UpdatePackageButton } from './UpdatePackageButton';

const UNSAVED_EVENT_NAME = '(unsaved) test event';

interface CodeSourceProps {
  functionDetail: FunctionDetail;
  /** A published version: its code is shown read-only. */
  qualifier?: string;
}

export function CodeSource({ functionDetail, qualifier }: CodeSourceProps) {
  const { functionName } = functionDetail;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const {
    data: code,
    error,
    isPending,
    refetch,
    dataUpdatedAt,
  } = useFunctionCode(functionName, qualifier);
  // The mutations live here, not in the workspace: a deploy remounts the workspace before the
  // mutation's own callbacks would run
  const deployCode = useDeployCode(functionName);
  const invokeFunction = useInvokeFunction(functionName);
  const testEvents = useTestEvents(functionName);
  const [output, setOutput] = useState<string | null>(null);

  const actions: CodeActions = {
    deploy: (changes) =>
      deployCode.mutate(changes, {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Successfully updated the function ${functionName}.`,
          }),
        onError: (deployError) =>
          reportError(deployError, `Failed to deploy the function ${functionName}`),
      }),
    isDeploying: deployCode.isPending,
    test: () => {
      const selectedEvent = testEvents.events.find((item) => item.name === testEvents.selectedName);
      const eventName = selectedEvent?.name ?? UNSAVED_EVENT_NAME;
      invokeFunction.mutate(
        {
          payload: selectedEvent?.event ?? DEFAULT_TEST_EVENT,
          invocationType: 'RequestResponse',
          qualifier,
        },
        {
          onSuccess: (result) => setOutput(formatExecutionOutput(result, eventName)),
          onError: (invokeError) =>
            reportError(invokeError, `Failed to invoke the function ${functionName}`),
        },
      );
    },
    isTesting: invokeFunction.isPending,
    testBlockedReason: editorTestBlockedReason(functionDetail),
    output,
  };

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Code source" />}
          actions={!qualifier && <UpdatePackageButton functionName={functionName} />}
        >
          Code source
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="code" onRetry={() => void refetch()} />
      )}
      {isPending && <LoadingState text="Loading code" />}
      {code && !code.editable && (
        <Alert type="info" header="The code cannot be shown">
          {code.unavailableReason ?? 'The deployment package cannot be opened in the editor.'}
        </Alert>
      )}
      {code?.editable && (
        // Starts over with the deployed files each time they are loaded again
        <CodeWorkspace
          key={dataUpdatedAt}
          functionDetail={functionDetail}
          qualifier={qualifier}
          code={code}
          actions={actions}
        />
      )}
    </Container>
  );
}
