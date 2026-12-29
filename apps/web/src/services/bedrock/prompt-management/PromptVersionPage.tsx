import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useSplitPanelOpenFromStart } from '../../../shell/split-panel';
import { formatDateTime } from '../../../utils/format';
import { isMissingResource } from '../bedrock-errors';
import { usePromptTestWindow } from './builder/PromptTestWindow';
import { TestVariables } from './builder/TestVariables';
import { usePromptTest } from './builder/use-prompt-test';
import { DeletePromptVersionModal } from './DeletePromptModal';
import { valuesFromPrompt, variablesIn } from './prompt-form';
import { promptPaths } from './prompt-paths';
import { usePromptVersion } from './prompt-queries';
import type { Prompt } from './prompt-types';
import { PromptContent } from './PromptContent';

function VersionTest({ prompt }: { prompt: Prompt }) {
  const values = useMemo(() => valuesFromPrompt(prompt), [prompt]);
  const test = usePromptTest();
  useSplitPanelOpenFromStart();
  usePromptTestWindow({ values, agentArn: prompt.agentArn, test });
  return <TestVariables variables={variablesIn(values)} test={test} />;
}

/** Version details, built without a capture from the sections in the AWS documentation. */
export function PromptVersionPage() {
  const { promptId = '', version = '' } = useParams();
  const navigate = useNavigate();
  const { data: prompt, error, isPending, refetch } = usePromptVersion(promptId, version);
  const [deletingPrompt, setDeletingPrompt] = useState<Prompt | null>(null);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Version not found"
        message={`The prompt ${promptId} has no version ${version}.`}
        backHref={promptPaths.prompt(promptId)}
        backText="View prompt"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="version" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !prompt) return <LoadingState text="Loading version" />;
    return (
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Overview</Header>}>
          <KeyValuePairs
            columns={4}
            items={[
              { label: 'Prompt', value: prompt.name },
              {
                label: 'Prompt ARN',
                value: <CopyableValue label="Prompt ARN" value={prompt.arn} />,
              },
              { label: 'Description', value: prompt.description ?? EMPTY_VALUE },
              { label: 'Date created', value: formatDateTime(prompt.createdAt) },
            ]}
          />
        </Container>
        <Container header={<Header variant="h2">Prompt version</Header>}>
          <PromptContent prompt={prompt} />
        </Container>
        {prompt.template && <VersionTest prompt={prompt} />}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={prompt && <Button onClick={() => setDeletingPrompt(prompt)}>Delete</Button>}
        >
          {`Version ${version}`}
        </Header>
      }
    >
      {renderContent()}
      {deletingPrompt && (
        <DeletePromptVersionModal
          prompt={deletingPrompt}
          version={version}
          onDismiss={() => setDeletingPrompt(null)}
          onDeleted={() => navigate(promptPaths.prompt(promptId))}
        />
      )}
    </ContentLayout>
  );
}
