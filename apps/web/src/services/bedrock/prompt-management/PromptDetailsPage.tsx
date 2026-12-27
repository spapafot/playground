import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { isMissingResource } from '../bedrock-errors';
import { ResourceTags } from '../components/ResourceTags';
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
        columns={3}
        items={[
          { label: 'Name', value: prompt.name },
          { label: 'ID', value: <CopyableValue label="ID" value={prompt.id} /> },
          { label: 'ARN', value: <CopyableValue label="ARN" value={prompt.arn} /> },
          { label: 'Description', value: prompt.description ?? EMPTY_VALUE },
          { label: 'KMS key', value: prompt.kmsKeyArn ?? 'AWS managed key' },
          { label: 'Creation time', value: formatDateTime(prompt.createdAt) },
          { label: 'Last updated', value: formatDateTime(prompt.updatedAt) },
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

/** Prompt details, built without a capture from the sections in the AWS documentation. */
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
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Button onClick={() => navigate(promptPaths.builder(prompt.id))}>
                  Edit in prompt builder
                </Button>
              }
            >
              Prompt draft
            </Header>
          }
        >
          <PromptContent prompt={prompt} />
        </Container>
        <PromptVersionsTable prompt={prompt} />
        <PromptTags promptId={prompt.id} />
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
          {prompt?.name ?? promptId}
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
