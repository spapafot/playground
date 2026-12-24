import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DEFAULT_TEST_EVENT } from '../lambda-format';
import {
  lambdaQueryKeys,
  useDeployCode,
  useFunctionCode,
  useInvokeFunction,
} from '../lambda-queries';
import type { CodeChanges, FunctionCode, FunctionDetail } from '../lambda-types';
import { editorTestBlockedReason } from '../test-tab/test-limits';
import { useTestEventList } from '../test-event-list';
import { CodeWorkspace, type CodeActions } from './CodeWorkspace';
import { formatExecutionOutput } from './execution-output';
import { UpdatePackageButton } from './UpdatePackageButton';

const UNSAVED_EVENT_NAME = '(unsaved) test event';

interface CodeSourceProps {
  functionDetail: FunctionDetail;
  /** A published version: its code is shown read-only. */
  qualifier?: string;
}

interface CodeEditorProps extends CodeSourceProps {
  code: FunctionCode;
  actions: Omit<CodeActions, 'deploy' | 'isDeploying'>;
  onDeployed: () => void;
}

/** The editor of one package. A deployment made elsewhere leaves the files and their changes. */
function CodeEditor({ functionDetail, qualifier, code, actions, onDeployed }: CodeEditorProps) {
  const { functionName } = functionDetail;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deployCode = useDeployCode(functionName);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(lambdaQueryKeys.code(functionName, qualifier), code);

  function deploy(changes: CodeChanges): void {
    const input = { ...changes, loaded: { codeSha256: loaded.codeSha256 } };
    deployCode.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated the function ${functionName}.` });
        onDeployed();
      },
      onError: (error) => {
        if (!reloadAfter(error)) {
          reportError(error, `Failed to deploy the function ${functionName}`);
        }
      },
    });
  }

  return (
    <SpaceBetween size="l">
      {hasChanged && (
        <ChangedElsewhereAlert setting="The code of the function">
          Deploying again writes the files that you changed into the package that is deployed now,
          over any change to the same files. To see that package first, copy your changes and open
          the page again.
        </ChangedElsewhereAlert>
      )}
      <CodeWorkspace
        functionDetail={functionDetail}
        qualifier={qualifier}
        code={code}
        actions={{ ...actions, deploy, isDeploying: deployCode.isPending }}
      />
    </SpaceBetween>
  );
}

export function CodeSource({ functionDetail, qualifier }: CodeSourceProps) {
  const { functionName } = functionDetail;
  const reportError = useReportError();
  const query = useFunctionCode(functionName, qualifier);
  const { error, refetch } = query;
  const code = freshData(query);
  // The editor starts over with the deployed files after each deployment of this page
  const [deployCount, setDeployCount] = useState(0);
  const startOver = () => setDeployCount((count) => count + 1);
  const invokeFunction = useInvokeFunction(functionName);
  const testEvents = useTestEventList(functionName);
  const [output, setOutput] = useState<string | null>(null);

  const actions = {
    test: () => {
      const selectedEvent = testEvents.selected;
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
          actions={
            !qualifier && <UpdatePackageButton functionName={functionName} onUpdated={startOver} />
          }
        >
          Code source
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="code" onRetry={() => void refetch()} />
      )}
      {!code && !error && <LoadingState text="Loading code" />}
      {code && !code.editable && (
        <Alert type="info" header="The code cannot be shown">
          {code.unavailableReason ?? 'The deployment package cannot be opened in the editor.'}
        </Alert>
      )}
      {code?.editable && (
        <CodeEditor
          key={deployCount}
          functionDetail={functionDetail}
          qualifier={qualifier}
          code={code}
          actions={actions}
          onDeployed={startOver}
        />
      )}
    </Container>
  );
}
