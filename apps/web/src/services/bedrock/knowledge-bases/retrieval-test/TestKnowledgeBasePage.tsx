import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { isMissingResource } from '../../bedrock-errors';
import { hasTextOutput } from '../../catalog/catalog-format';
import type { ModelSelection } from '../../components/model-selection';
import { ModelSelectField } from '../../components/ModelSelectField';
import {
  DEFAULT_RETRIEVAL_DRAFT,
  hasRetrievalErrors,
  toRetrievalSettings,
} from '../../components/retrieval-draft';
import { RetrievalConfigurationsModal } from '../../components/RetrievalConfigurationsModal';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import { useKnowledgeBase } from '../knowledge-bases-queries';
import type { KnowledgeBase } from '../knowledge-bases-types';
import { Conversation } from './Conversation';

function KnowledgeBaseTest({ knowledgeBase }: { knowledgeBase: KnowledgeBase }) {
  const [generatesResponses, setGeneratesResponses] = useState(false);
  const [model, setModel] = useState<ModelSelection | null>(null);
  const [retrieval, setRetrieval] = useState(DEFAULT_RETRIEVAL_DRAFT);
  const [showsConfigurations, setShowsConfigurations] = useState(false);
  const [question, setQuestion] = useState('');
  const [conversationNumber, setConversationNumber] = useState(0);
  const isManaged = knowledgeBase.type === 'MANAGED';

  function startConversation(): void {
    setConversationNumber((number) => number + 1);
  }

  function blockedReason(): string | undefined {
    if (generatesResponses && !model) return 'Select a model to generate responses.';
    return hasRetrievalErrors(retrieval)
      ? 'The configurations have values that are not valid.'
      : undefined;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={knowledgeBase.name}
          actions={<Button onClick={() => setShowsConfigurations(true)}>Configurations</Button>}
        >
          Test Knowledge Base
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          The emulator orders the passages by the words that they share with your question, and also
          returns passages that share none (score 0). It runs no language model, so a generated
          response is a fixed notice with these passages. It does not store the attributes of
          .metadata.json files, so a filter on them finds nothing.
        </Alert>
        <Container>
          <SpaceBetween size="l">
            <Toggle
              checked={generatesResponses}
              description="Changing this clears the chat."
              onChange={({ detail }) => {
                setGeneratesResponses(detail.checked);
                startConversation();
              }}
            >
              Generate responses
            </Toggle>
            {generatesResponses && (
              <FormField label="Model" description="Changing the model clears the chat.">
                <ModelSelectField
                  value={model}
                  filterModel={hasTextOutput}
                  onChange={(selection) => {
                    setModel(selection);
                    startConversation();
                  }}
                />
              </FormField>
            )}
            <Conversation
              key={conversationNumber}
              knowledgeBaseId={knowledgeBase.id}
              isManaged={isManaged}
              model={generatesResponses ? model : null}
              settings={toRetrievalSettings(retrieval)}
              blockedReason={blockedReason()}
              question={question}
              onQuestionChange={setQuestion}
              onClear={startConversation}
            />
          </SpaceBetween>
        </Container>
      </SpaceBetween>
      {showsConfigurations && (
        <RetrievalConfigurationsModal
          value={retrieval}
          isManaged={isManaged}
          onChange={setRetrieval}
          onDismiss={() => setShowsConfigurations(false)}
        />
      )}
    </ContentLayout>
  );
}

/** The console's test window as a page of its own, built without a capture. */
export function TestKnowledgeBasePage() {
  const { knowledgeBaseId = '' } = useParams();
  const { data: knowledgeBase, error, refetch } = useKnowledgeBase(knowledgeBaseId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Knowledge Base not found"
        message={`No Knowledge Base has the ID ${knowledgeBaseId}.`}
        backHref={knowledgeBasesPaths.list}
        backText="View Knowledge Bases (KB)"
      />
    );
  }
  // A failed refresh must not close the conversation
  if (knowledgeBase) return <KnowledgeBaseTest knowledgeBase={knowledgeBase} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="Knowledge Base"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading Knowledge Base" />;
}
