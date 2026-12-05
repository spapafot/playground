import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../../config';
import {
  contentFilterLabel,
  formatScore,
  parsePolicyArn,
  piiTypeLabel,
  sensitiveActionLabel,
  strengthLabel,
  versionLabel,
} from '../safeguards-format';
import { usePolicies } from '../safeguards-queries';
import type {
  ContentFilter,
  DeniedTopic,
  GuardrailPolicies,
  PiiEntity,
  RegexFilter,
} from '../safeguards-types';
import { GUARDRAIL_STEP } from './guardrail-form';

const NOT_CONFIGURED = 'Not configured';

interface SectionProps {
  title: string;
  step: number;
  onEdit?: (step: number) => void;
  children: ReactNode;
}

function Section({ title, step, onEdit, children }: SectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            onEdit && (
              <Button ariaLabel={`Edit ${title}`} onClick={() => onEdit(step)}>
                Edit
              </Button>
            )
          }
        >
          {title}
        </Header>
      }
    >
      {children}
    </Container>
  );
}

function NotConfigured() {
  return <Box color="text-body-secondary">{NOT_CONFIGURED}</Box>;
}

function PolicyTable<Item>({
  items,
  columns,
  label,
}: {
  items: Item[];
  columns: TableProps.ColumnDefinition<Item>[];
  label: string;
}) {
  return (
    <Table
      variant="embedded"
      items={items}
      columnDefinitions={columns}
      ariaLabels={{ tableLabel: label }}
      wrapLines
    />
  );
}

const CONTENT_FILTER_COLUMNS: TableProps.ColumnDefinition<ContentFilter>[] = [
  { id: 'type', header: 'Category', cell: (filter) => contentFilterLabel(filter.type) },
  { id: 'input', header: 'Prompts', cell: (filter) => strengthLabel(filter.inputStrength) },
  { id: 'output', header: 'Responses', cell: (filter) => strengthLabel(filter.outputStrength) },
];

const TOPIC_COLUMNS: TableProps.ColumnDefinition<DeniedTopic>[] = [
  { id: 'name', header: 'Name', cell: (topic) => topic.name, isRowHeader: true },
  { id: 'definition', header: 'Definition', cell: (topic) => topic.definition },
  {
    id: 'examples',
    header: 'Sample phrases',
    cell: (topic) => (topic.examples.length > 0 ? topic.examples.join(', ') : EMPTY_VALUE),
  },
];

const PII_COLUMNS: TableProps.ColumnDefinition<PiiEntity>[] = [
  { id: 'type', header: 'PII type', cell: (entity) => piiTypeLabel(entity.type) },
  {
    id: 'action',
    header: 'Guardrail behavior',
    cell: (entity) => sensitiveActionLabel(entity.action),
  },
];

const REGEX_COLUMNS: TableProps.ColumnDefinition<RegexFilter>[] = [
  { id: 'name', header: 'Name', cell: (regex) => regex.name, isRowHeader: true },
  { id: 'pattern', header: 'Regex pattern', cell: (regex) => regex.pattern },
  {
    id: 'action',
    header: 'Guardrail behavior',
    cell: (regex) => sensitiveActionLabel(regex.action),
  },
  { id: 'description', header: 'Description', cell: (regex) => regex.description ?? EMPTY_VALUE },
];

/** "<policy name> (Version <n>)", or the ARN until the policies are loaded. */
function ReasoningPolicyNames({ policyArns }: { policyArns: string[] }) {
  const { data: policies } = usePolicies();
  return (
    <SpaceBetween size="xxs">
      {policyArns.map((arn) => {
        const { policyId, version } = parsePolicyArn(arn);
        const policy = policies?.find((candidate) => candidate.id === policyId);
        return <Box key={arn}>{policy ? `${policy.name} (${versionLabel(version)})` : arn}</Box>;
      })}
    </SpaceBetween>
  );
}

interface GuardrailPolicySectionsProps {
  policies: GuardrailPolicies;
  /** Shows an Edit button per section that opens the wizard step. */
  onEdit?: (step: number) => void;
}

/** A guardrail's policies, one container per wizard step (details page and review step). */
export function GuardrailPolicySections({ policies, onEdit }: GuardrailPolicySectionsProps) {
  const grounding = policies.contextualGrounding;
  const reasoning = policies.automatedReasoning;
  const hasWordFilters = policies.profanityFilter || policies.words.length > 0;
  const hasSensitiveFilters = policies.piiEntities.length > 0 || policies.regexes.length > 0;
  return (
    <SpaceBetween size="l">
      <Section title="Content filters" step={GUARDRAIL_STEP.contentFilters} onEdit={onEdit}>
        {policies.contentFilters.length > 0 ? (
          <PolicyTable
            items={policies.contentFilters}
            columns={CONTENT_FILTER_COLUMNS}
            label="Content filters"
          />
        ) : (
          <NotConfigured />
        )}
      </Section>
      <Section title="Denied topics" step={GUARDRAIL_STEP.deniedTopics} onEdit={onEdit}>
        {policies.deniedTopics.length > 0 ? (
          <PolicyTable
            items={policies.deniedTopics}
            columns={TOPIC_COLUMNS}
            label="Denied topics"
          />
        ) : (
          <NotConfigured />
        )}
      </Section>
      <Section title="Word filters" step={GUARDRAIL_STEP.wordFilters} onEdit={onEdit}>
        {hasWordFilters ? (
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Profanity filter',
                value: policies.profanityFilter ? 'Enabled' : 'Disabled',
              },
              {
                label: 'Custom words and phrases',
                value: policies.words.length > 0 ? policies.words.join(', ') : EMPTY_VALUE,
              },
            ]}
          />
        ) : (
          <NotConfigured />
        )}
      </Section>
      <Section
        title="Sensitive information filters"
        step={GUARDRAIL_STEP.sensitiveInformation}
        onEdit={onEdit}
      >
        {hasSensitiveFilters ? (
          <SpaceBetween size="m">
            {policies.piiEntities.length > 0 && (
              <PolicyTable items={policies.piiEntities} columns={PII_COLUMNS} label="PII types" />
            )}
            {policies.regexes.length > 0 && (
              <PolicyTable
                items={policies.regexes}
                columns={REGEX_COLUMNS}
                label="Regex patterns"
              />
            )}
          </SpaceBetween>
        ) : (
          <NotConfigured />
        )}
      </Section>
      <Section
        title="Contextual grounding check"
        step={GUARDRAIL_STEP.contextualGrounding}
        onEdit={onEdit}
      >
        {grounding ? (
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Grounding score threshold',
                value: formatScore(grounding.groundingThreshold),
              },
              {
                label: 'Relevance score threshold',
                value: formatScore(grounding.relevanceThreshold),
              },
            ]}
          />
        ) : (
          <NotConfigured />
        )}
      </Section>
      <Section
        title="Automated Reasoning check"
        step={GUARDRAIL_STEP.automatedReasoning}
        onEdit={onEdit}
      >
        {reasoning ? (
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Policies',
                value: <ReasoningPolicyNames policyArns={reasoning.policyArns} />,
              },
              {
                label: 'Confidence threshold',
                value: formatScore(reasoning.confidenceThreshold),
              },
            ]}
          />
        ) : (
          <NotConfigured />
        )}
      </Section>
    </SpaceBetween>
  );
}
