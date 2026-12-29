import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { Pane } from '../../../../components/PaneLayout';
import { hasTextOutput } from '../../catalog/catalog-format';
import { ModelSelectField } from '../../components/ModelSelectField';
import type { KnowledgeBase } from '../knowledge-bases-types';
import { AddManagedKnowledgeBase } from './AddManagedKnowledgeBase';
import { AgenticModelField } from './AgenticModelField';
import { KnowledgeBaseSection } from './KnowledgeBaseSection';
import { ModelStepSections } from './ModelStepSections';
import {
  type AddedKnowledgeBase,
  configurationsText,
  isAgentic,
  maxSourceChunks,
  type TestApi,
  type TestConfigurationErrors,
  type TestConfigurations,
  usedKnowledgeBases,
} from './test-configurations';
import { knowledgeBaseSection, type Sections } from './use-sections';

interface ApiOption {
  value: TestApi;
  label: ReactNode;
  description: string;
  /** The only kind of Knowledge Base that can use it, and what the others say instead. */
  only?: { managed: boolean; unsupportedText: string };
}

const API_OPTIONS: ApiOption[] = [
  {
    value: 'AGENTIC_GENERATE',
    label: (
      <>
        Agentic retrieval with answer generation - <i>new</i>
      </>
    ),
    description:
      'Get synthesized answers from your data through intelligent multi-source retrieval and foundation model-powered response generation.',
    only: {
      managed: true,
      unsupportedText:
        'Not supported for this KB type. Agentic retrieval with answer generation is only available for Managed Knowledge Bases.',
    },
  },
  {
    value: 'AGENTIC_RETRIEVE',
    label: (
      <>
        Agentic retrieval only - <i>new</i>
      </>
    ),
    description:
      'Retrieve relevant passages from your data through intelligent, multi-source retrieval without generating a synthesized response.',
    only: {
      managed: true,
      unsupportedText:
        'Not supported for this KB type. Agentic retrieval is only available for Managed Knowledge Bases.',
    },
  },
  {
    value: 'RETRIEVE',
    label: 'Standard retrieval only',
    description: 'Retrieve relevant content directly from a single KB.',
  },
  {
    value: 'GENERATE',
    label: 'Standard retrieval with answer generation',
    description:
      'Query the data sources and generate responses based on the retrieved results by using the specified foundation model.',
    only: {
      managed: false,
      unsupportedText:
        'Not supported for Managed KBs. Use agentic retrieval with answer generation instead.',
    },
  },
];

interface ConfigurationsPaneProps {
  knowledgeBase: KnowledgeBase;
  /** The arrow that hides this pane. */
  start: ReactNode;
  sections: Sections;
  value: TestConfigurations;
  errors: TestConfigurationErrors;
  onChange: (changes: Partial<TestConfigurations>) => void;
  onReset: () => void;
}

/** The left side of the test: what is asked, and how. */
export function ConfigurationsPane({
  knowledgeBase,
  start,
  sections,
  value,
  errors,
  onChange,
  onReset,
}: ConfigurationsPaneProps) {
  const generates = value.api === 'GENERATE';
  const usesAgent = isAgentic(value.api);
  const maxChunks = maxSourceChunks(value.api);
  const isManaged = knowledgeBase.type === 'MANAGED';
  const added = usedKnowledgeBases(value);

  function addKnowledgeBases(knowledgeBases: AddedKnowledgeBase[]): void {
    onChange({ added: [...value.added, ...knowledgeBases] });
    knowledgeBases.forEach(({ id }) =>
      sections.setOpen(knowledgeBaseSection(id, 'knowledge-base'), true),
    );
  }

  function changeAdded(id: string, changes: Partial<AddedKnowledgeBase>): void {
    onChange({
      added: value.added.map((other) => (other.id === id ? { ...other, ...changes } : other)),
    });
  }
  return (
    <Pane
      title="Configurations"
      start={start}
      actions={
        <>
          <CopyToClipboard
            variant="icon"
            textToCopy={configurationsText(value)}
            copyButtonAriaLabel="Copy configurations"
            copySuccessText="Configurations copied"
            copyErrorText="Failed to copy the configurations"
          />
          <Button
            variant="icon"
            iconName={sections.isAnyOpen ? 'shrink' : 'expand'}
            ariaLabel={sections.isAnyOpen ? 'Collapse all' : 'Expand all'}
            onClick={sections.isAnyOpen ? sections.closeAll : sections.openAll}
          />
          <Button
            variant="icon"
            iconName="refresh"
            ariaLabel="Reset configurations"
            onClick={onReset}
          />
        </>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween size="s">
          <Box variant="h3">API</Box>
          <ExpandableSection
            variant="container"
            headingTagOverride="h4"
            headerText="Retrieval and response generation"
            expanded={sections.isOpen('api')}
            onChange={({ detail }) => sections.setOpen('api', detail.expanded)}
          >
            <SpaceBetween size="m">
              <RadioGroup
                ariaLabel="Retrieval and response generation"
                value={value.api}
                items={API_OPTIONS.map(({ only, ...option }) =>
                  only && only.managed !== isManaged
                    ? { ...option, description: only.unsupportedText, disabled: true }
                    : option,
                )}
                onChange={({ detail }) => onChange({ api: detail.value as TestApi })}
              />
              {usesAgent && (
                <AgenticModelField
                  value={value.model}
                  generatesAnswer={value.api === 'AGENTIC_GENERATE'}
                  onChange={(model) => onChange({ model })}
                />
              )}
              {generates && (
                <FormField
                  label="Model"
                  description="Choose a model for query planning and response generation."
                >
                  <ModelSelectField
                    value={value.model}
                    filterModel={hasTextOutput}
                    onChange={(model) => onChange({ model })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
        <SpaceBetween size="s">
          <Box variant="h3">
            KBs{' '}
            <Box variant="span" color="text-body-secondary" fontWeight="normal">
              ({1 + added.length})
            </Box>
          </Box>
          <KnowledgeBaseSection
            id={knowledgeBase.id}
            name={knowledgeBase.name}
            description={
              knowledgeBase.embeddingModelArn
                ? 'Bedrock embeddings model'
                : 'Managed embeddings model'
            }
            isManaged={isManaged}
            isS3VectorStore={knowledgeBase.vectorStore?.type === 'S3_VECTORS'}
            isAgentic={usesAgent}
            maxSourceChunks={maxChunks}
            sections={sections}
            value={value}
            errors={errors.retrieval}
            onChange={onChange}
          />
          {added.map((other) => (
            <KnowledgeBaseSection
              key={other.id}
              id={other.id}
              name={other.name}
              description="Managed embeddings model"
              isManaged
              isS3VectorStore={false}
              isAgentic={usesAgent}
              maxSourceChunks={maxChunks}
              sections={sections}
              value={other}
              errors={errors.added[other.id]}
              onChange={(changes) => changeAdded(other.id, changes)}
              onRemove={() => onChange({ added: value.added.filter(({ id }) => id !== other.id) })}
            />
          ))}
          <AddManagedKnowledgeBase
            usedIds={[knowledgeBase.id, ...value.added.map(({ id }) => id)]}
            isAvailable={usesAgent}
            onAdd={addKnowledgeBases}
          />
        </SpaceBetween>
        {generates && (
          <ModelStepSections
            name="Generation"
            promptInfo={<InfoLink topic="Generation prompt" />}
            parametersInfo={<InfoLink topic="Generation inference parameters" />}
            promptDescription="Defines how the model handles the user prompt. You can edit the default prompt to create a custom one for your use case."
            parametersDescription="Set values to influence the responses that the model provides when you query your Knowledge Base."
            promptConstraint="Write $search_results$ where the passages belong and $query$ where the question belongs. Up to 4,000 characters."
            promptSection="generation-prompt"
            parametersSection="generation-parameters"
            sections={sections}
            value={value.generation}
            errors={errors.generation}
            onChange={(generation) => onChange({ generation })}
          />
        )}
        {generates && (
          <ModelStepSections
            name="Orchestration"
            promptInfo={<InfoLink topic="Orchestration prompt" />}
            parametersInfo={<InfoLink topic="Orchestration inference parameters" />}
            promptDescription="Defines how the model guides the orchestration process in generating a response. You can edit the default prompt to create a custom one for your use case."
            parametersDescription="Set values to influence the responses that the model provides when you query your Knowledge Base in the orchestration step."
            promptConstraint="Write $conversation_history$ and $output_format_instructions$ where they belong. Up to 4,000 characters."
            promptSection="orchestration-prompt"
            parametersSection="orchestration-parameters"
            sections={sections}
            value={value.orchestration}
            errors={errors.orchestration}
            onChange={(orchestration) => onChange({ orchestration })}
          />
        )}
      </SpaceBetween>
    </Pane>
  );
}
