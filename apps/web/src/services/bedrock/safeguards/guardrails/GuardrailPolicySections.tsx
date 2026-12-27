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
  LimitedCheck,
  PiiEntity,
  RegexFilter,
  TieredPolicy,
} from '../safeguards-types';
import { GUARDRAIL_STEP } from './guardrail-form';
import { TIER_LABELS, tierLabel } from './guardrail-tiers';
import { limitText, PROFANITY_LIST } from './limited-checks';
import { LimitNote } from './LimitNote';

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

/** What an entry is called, with a note when it is off or only detects. */
function nameCell<Item>(
  limitedChecks: readonly LimitedCheck[],
  list: LimitedCheck['list'],
  read: (item: Item) => { label: string; entry: string },
): (item: Item) => ReactNode {
  return (item) => {
    const { label, entry } = read(item);
    return (
      <>
        {label}
        <LimitNote limitedChecks={limitedChecks} list={list} entry={entry} />
      </>
    );
  };
}

const contentFilterColumns = (
  limitedChecks: readonly LimitedCheck[],
): TableProps.ColumnDefinition<ContentFilter>[] => [
  {
    id: 'type',
    header: 'Category',
    cell: nameCell(limitedChecks, 'contentFilters', ({ type }) => ({
      label: contentFilterLabel(type),
      entry: type,
    })),
  },
  { id: 'input', header: 'Prompts', cell: (filter) => strengthLabel(filter.inputStrength) },
  { id: 'output', header: 'Responses', cell: (filter) => strengthLabel(filter.outputStrength) },
];

const topicColumns = (
  limitedChecks: readonly LimitedCheck[],
): TableProps.ColumnDefinition<DeniedTopic>[] => [
  {
    id: 'name',
    header: 'Name',
    cell: nameCell(limitedChecks, 'deniedTopics', ({ name }) => ({ label: name, entry: name })),
    isRowHeader: true,
  },
  { id: 'definition', header: 'Definition', cell: (topic) => topic.definition },
  {
    id: 'examples',
    header: 'Sample phrases',
    cell: (topic) => (topic.examples.length > 0 ? topic.examples.join(', ') : EMPTY_VALUE),
  },
];

const piiColumns = (
  limitedChecks: readonly LimitedCheck[],
): TableProps.ColumnDefinition<PiiEntity>[] => [
  {
    id: 'type',
    header: 'PII type',
    cell: nameCell(limitedChecks, 'piiEntities', ({ type }) => ({
      label: piiTypeLabel(type),
      entry: type,
    })),
  },
  {
    id: 'action',
    header: 'Guardrail behavior',
    cell: (entity) => sensitiveActionLabel(entity.action),
  },
];

const regexColumns = (
  limitedChecks: readonly LimitedCheck[],
): TableProps.ColumnDefinition<RegexFilter>[] => [
  {
    id: 'name',
    header: 'Name',
    cell: nameCell(limitedChecks, 'regexes', ({ name }) => ({ label: name, entry: name })),
    isRowHeader: true,
  },
  { id: 'pattern', header: 'Regex pattern', cell: (regex) => regex.pattern },
  {
    id: 'action',
    header: 'Guardrail behavior',
    cell: (regex) => sensitiveActionLabel(regex.action),
  },
  { id: 'description', header: 'Description', cell: (regex) => regex.description ?? EMPTY_VALUE },
];

function tierItem({ tiers }: GuardrailPolicies, policy: TieredPolicy) {
  return { label: TIER_LABELS[policy], value: tierLabel(tiers[policy]) };
}

function withLimit(word: string, limitedChecks: readonly LimitedCheck[]): string {
  const text = limitText(limitedChecks, 'words', word);
  return text ? `${word} (${text})` : word;
}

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
  const { limitedChecks } = policies;
  const hasWordFilters = policies.profanityFilter || policies.words.length > 0;
  const hasSensitiveFilters = policies.piiEntities.length > 0 || policies.regexes.length > 0;
  return (
    <SpaceBetween size="l">
      <Section title="Content filters" step={GUARDRAIL_STEP.contentFilters} onEdit={onEdit}>
        {policies.contentFilters.length > 0 ? (
          <SpaceBetween size="m">
            <PolicyTable
              items={policies.contentFilters}
              columns={contentFilterColumns(limitedChecks)}
              label="Content filters"
            />
            <KeyValuePairs items={[tierItem(policies, 'contentFilters')]} />
          </SpaceBetween>
        ) : (
          <NotConfigured />
        )}
      </Section>
      <Section title="Denied topics" step={GUARDRAIL_STEP.deniedTopics} onEdit={onEdit}>
        {policies.deniedTopics.length > 0 ? (
          <SpaceBetween size="m">
            <PolicyTable
              items={policies.deniedTopics}
              columns={topicColumns(limitedChecks)}
              label="Denied topics"
            />
            <KeyValuePairs items={[tierItem(policies, 'deniedTopics')]} />
          </SpaceBetween>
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
                value: policies.profanityFilter ? (
                  <>
                    Enabled
                    <LimitNote
                      limitedChecks={limitedChecks}
                      list="profanityFilter"
                      entry={PROFANITY_LIST}
                    />
                  </>
                ) : (
                  'Disabled'
                ),
              },
              {
                label: 'Custom words and phrases',
                value:
                  policies.words.map((word) => withLimit(word, limitedChecks)).join(', ') ||
                  EMPTY_VALUE,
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
              <PolicyTable
                items={policies.piiEntities}
                columns={piiColumns(limitedChecks)}
                label="PII types"
              />
            )}
            {policies.regexes.length > 0 && (
              <PolicyTable
                items={policies.regexes}
                columns={regexColumns(limitedChecks)}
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
            columns={3}
            items={[
              {
                label: 'Grounding score threshold',
                value: (
                  <>
                    {formatScore(grounding.groundingThreshold)}
                    <LimitNote
                      limitedChecks={limitedChecks}
                      list="contextualGrounding"
                      entry="GROUNDING"
                    />
                  </>
                ),
              },
              {
                label: 'Relevance score threshold',
                value: (
                  <>
                    {formatScore(grounding.relevanceThreshold)}
                    <LimitNote
                      limitedChecks={limitedChecks}
                      list="contextualGrounding"
                      entry="RELEVANCE"
                    />
                  </>
                ),
              },
              tierItem(policies, 'contextualGrounding'),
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
