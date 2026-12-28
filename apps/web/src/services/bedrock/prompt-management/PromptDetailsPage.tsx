import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { isMissingResource } from '../bedrock-errors';
import { ResourceTags } from '../components/ResourceTags';
import { CreatePromptVersionButton } from './CreatePromptVersionButton';
import { DeletePromptModal } from './DeletePromptModal';
import { EditPromptModal } from './EditPromptModal';
import { promptPaths } from './prompt-paths';
import { usePrompt, usePromptTags, useSetPromptTags } from './prompt-queries';
import type { Prompt } from './prompt-types';
import { PromptContent } from './PromptContent';
import { PromptVersionsTable } from './PromptVersionsTable';

function PromptOverview({ prompt }: { prompt: Prompt }) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button ariaLabel="Edit overview" onClick={() => setIsEditing(true)}>
              Edit
            </Button>
          }
        >
          Overview
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Name', value: prompt.name },
              { label: 'Description', value: prompt.description ?? EMPTY_VALUE },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Date created', value: formatDateTime(prompt.createdAt) },
              { label: 'Last updated', value: formatDateTime(prompt.updatedAt) },
            ],
          },
          {
            type: 'group',
            items: [
              {
                label: 'Prompt ARN',
                value: <CopyableValue label="Prompt ARN" value={prompt.arn} />,
              },
            ],
          },
          {
            type: 'group',
            items: [{ label: 'Encryption settings', value: prompt.kmsKeyArn ?? 'AWS managed' }],
          },
        ]}
      />
      {isEditing && <EditPromptModal prompt={prompt} onDismiss={() => setIsEditing(false)} />}
    </Container>
  );
}

function PromptTags({ promptId }: { promptId: string }) {
  return (
    <ResourceTags
      query={usePromptTags(promptId)}
      mutation={useSetPromptTags(promptId)}
      resourceLabel="prompt"
    />
  );
}

/** Prompt details (docs/screens/bedrock-prompt-management.md). */
export function PromptDetailsPage() {
  const { promptId = '' } = useParams();
  const navigate = useNavigate();
  const { data: prompt, error, isPending, refetch } = usePrompt(promptId);
  const [deletingPrompt, setDeletingPrompt] = useState<Prompt | null>(null);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Prompt not found"
        message={`No prompt has the ID ${promptId}.`}
        backHref={promptPaths.list}
        backText="View prompts"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="prompt" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !prompt) return <LoadingState text="Loading prompt" />;
    return (
      <SpaceBetween size="l">
        <PromptOverview prompt={prompt} />
        <PromptTags promptId={prompt.id} />
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Prompt builder" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <CreatePromptVersionButton
                    prompt={prompt}
                    disabledReason={
                      prompt.template ? undefined : 'Write the prompt in the prompt builder first.'
                    }
                  />
                  <Button onClick={() => navigate(promptPaths.builder(prompt.id))}>
                    Edit in prompt builder
                  </Button>
                </SpaceBetween>
              }
            >
              Prompt draft
            </Header>
          }
        >
          <PromptContent prompt={prompt} />
        </Container>
        <PromptVersionsTable prompt={prompt} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            prompt && <Button onClick={() => setDeletingPrompt(prompt)}>Delete prompt</Button>
          }
        >
          Prompt details: {prompt?.name ?? promptId}
        </Header>
      }
    >
      {renderContent()}
      {deletingPrompt && (
        <DeletePromptModal
          prompt={deletingPrompt}
          onDismiss={() => setDeletingPrompt(null)}
          onDeleted={() => navigate(promptPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
