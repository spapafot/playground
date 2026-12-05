import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { StatusCell } from '../components/StatusCell';
import { formatNetworkMode, toolDescription, toolName } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useCodeInterpreter } from '../tools-queries';

/** Built without a capture: the details of a code interpreter; it has no actions. */
export function CodeInterpreterDetailsPage() {
  const { codeInterpreterId = '' } = useParams();
  const { data: tool, error, isPending, refetch } = useCodeInterpreter(codeInterpreterId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Code interpreter not found"
        message={`Code interpreter ${codeInterpreterId} does not exist in the emulator.`}
        backHref={toolsPaths.codeInterpreter}
        backText="Go to Code interpreter"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="code interpreter"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !tool) return <LoadingState text="Loading code interpreter" />;
    return (
      <Container header={<Header variant="h2">Code interpreter details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: toolName(tool) },
            { label: 'Code interpreter ID', value: tool.id },
            {
              label: 'Code interpreter ARN',
              value: <CopyableValue label="Code interpreter ARN" value={tool.arn} />,
            },
            { label: 'Status', value: <StatusCell status={tool.status} /> },
            { label: 'Type', value: tool.builtIn ? 'Built-in' : 'Custom' },
            { label: 'Description', value: toolDescription(tool) },
            { label: 'Network mode', value: formatNetworkMode(tool.networkMode) },
            { label: 'Execution role', value: tool.executionRoleArn ?? EMPTY_VALUE },
            { label: 'Created', value: formatDateTime(tool.createdAt) },
            { label: 'Last updated', value: formatDateTime(tool.lastUpdatedAt) },
          ]}
        />
      </Container>
    );
  }

  return (
    <ContentLayout
      header={<Header variant="h1">{tool ? toolName(tool) : codeInterpreterId}</Header>}
    >
      {renderContent()}
    </ContentLayout>
  );
}
