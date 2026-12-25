import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { hasTextOutput } from '../../../catalog/catalog-format';
import { ModelSelectField } from '../../../components/ModelSelectField';
import { RetrievalConfigurationsModal } from '../../../components/RetrievalConfigurationsModal';
import { hasErrors } from '../../../components/form-errors';
import { KnowledgeBaseField } from './KnowledgeBaseField';
import { defaultRagMetrics, type RagErrors, type RagSourceType, type RagValues } from './rag-form';

const RESPONSE = 'response';
const RETRIEVAL_ONLY = 'retrieval-only';

interface RagSourceContainerProps {
  values: RagValues;
  errors: RagErrors | null;
  onChange: (changes: Partial<RagValues>) => void;
}

/** Which knowledge base, or which responses of your own, and what of it is evaluated. */
export function RagSourceContainer({ values, errors, onChange }: RagSourceContainerProps) {
  const [showsConfigurations, setShowsConfigurations] = useState(false);
  const usesKnowledgeBase = values.sourceType === 'knowledgeBase';

  return (
    <Container header={<Header variant="h2">Inference source</Header>}>
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Select source"
          description="Choose Bedrock Knowledge Bases or provide custom pre-generated RAG inference with dataset."
        >
          <Tiles
            columns={2}
            value={values.sourceType}
            items={[
              {
                value: 'knowledgeBase',
                label: 'Bedrock Knowledge Base',
                description: 'Select Knowledge Base created within Bedrock services.',
              },
              {
                value: 'ownRagResponses',
                label: 'Bring your own inference responses',
                description:
                  'Provide both prompts and responses you already retrieved in your input dataset.',
              },
            ]}
            onChange={({ detail }) => onChange({ sourceType: detail.value as RagSourceType })}
          />
        </FormField>
        {usesKnowledgeBase ? (
          <KnowledgeBaseField
            value={values.knowledgeBaseId}
            errorText={errors?.knowledgeBaseId}
            onChange={(knowledgeBaseId) => onChange({ knowledgeBaseId })}
          />
        ) : (
          <FormField
            label="Source name"
            description="The name must match the knowledgeBaseIdentifier in your prompt dataset."
            constraintText="The name can have up to 256 characters and no spaces. Valid characters: a-z, A-Z, 0-9, -(hyphen), _(underscore) and .(period)."
            errorText={errors?.sourceName}
          >
            <Input
              value={values.sourceName}
              onChange={({ detail }) => onChange({ sourceName: detail.value })}
            />
          </FormField>
        )}
        <FormField
          stretch
          label="Evaluation type"
          description="Evaluate only the retrieval of text chunks or both retrieval and response generation (different metrics apply)."
        >
          <Tiles
            columns={2}
            value={values.retrievalOnly ? RETRIEVAL_ONLY : RESPONSE}
            items={[
              {
                value: RESPONSE,
                label: 'Retrieval and response generation',
                description:
                  'Evaluate both information retrieval from data sources and response generation using LLM model.',
              },
              {
                value: RETRIEVAL_ONLY,
                label: 'Retrieval only',
                description:
                  'Provide both prompts and responses you already retrieved in your input dataset.',
              },
            ]}
            onChange={({ detail }) => {
              const retrievalOnly = detail.value === RETRIEVAL_ONLY;
              // The two types have no metric in common
              onChange({ retrievalOnly, metrics: defaultRagMetrics(retrievalOnly) });
            }}
          />
        </FormField>
        {usesKnowledgeBase && !values.retrievalOnly && (
          <FormField
            label="Response generator model"
            description="Choose a model for response generation for this evaluation job."
            errorText={errors?.responseModel}
          >
            <ModelSelectField
              purpose="Response generator model"
              value={values.responseModel}
              filterModel={hasTextOutput}
              onChange={(responseModel) => onChange({ responseModel })}
            />
          </FormField>
        )}
        {usesKnowledgeBase && (
          <FormField
            errorText={
              hasErrors(errors?.retrieval)
                ? 'The configurations have values that are not valid.'
                : undefined
            }
          >
            <Box fontSize="body-s">
              You can also adjust other run time{' '}
              <Link fontSize="body-s" onFollow={() => setShowsConfigurations(true)}>
                configurations
              </Link>{' '}
              to see how they impact the Knowledge Base.
            </Box>
          </FormField>
        )}
      </SpaceBetween>
      {showsConfigurations && (
        <RetrievalConfigurationsModal
          value={values.retrieval}
          onChange={(retrieval) => onChange({ retrieval })}
          onDismiss={() => setShowsConfigurations(false)}
        />
      )}
    </Container>
  );
}
