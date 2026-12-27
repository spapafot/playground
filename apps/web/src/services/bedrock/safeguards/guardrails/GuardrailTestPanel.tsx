import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EMPTY_VALUE } from '../../../../config';
import { useReportError } from '../../../../shell/notifications';
import {
  findingActionLabel,
  findingPolicyLabel,
  findingTypeLabel,
  formatScore,
  sentenceCase,
  versionLabel,
} from '../safeguards-format';
import {
  useApplyGuardrail,
  useGuardrailVersion,
  useGuardrailVersions,
} from '../safeguards-queries';
import {
  DRAFT_VERSION,
  type ApplyGuardrailResult,
  type Guardrail,
  type GuardrailFinding,
  type GuardrailSource,
} from '../safeguards-types';

const INTERVENED = 'GUARDRAIL_INTERVENED';

const SOURCE_ITEMS = [
  { value: 'INPUT', label: 'Prompt', description: 'Test the text as a user prompt.' },
  { value: 'OUTPUT', label: 'Model response', description: 'Test the text as a model response.' },
];

/** Confidence and strength for content filters, score and threshold for grounding. */
function findingDetails(finding: GuardrailFinding): string {
  const parts: string[] = [];
  if (finding.confidence) parts.push(`Confidence: ${sentenceCase(finding.confidence)}`);
  if (finding.filterStrength)
    parts.push(`Filter strength: ${sentenceCase(finding.filterStrength)}`);
  if (finding.score !== null) parts.push(`Score: ${formatScore(finding.score)}`);
  if (finding.threshold !== null) parts.push(`Threshold: ${formatScore(finding.threshold)}`);
  return parts.length > 0 ? parts.join(', ') : EMPTY_VALUE;
}

const FINDING_COLUMNS: TableProps.ColumnDefinition<GuardrailFinding>[] = [
  { id: 'policy', header: 'Policy', cell: (finding) => findingPolicyLabel(finding.policy) },
  {
    id: 'type',
    header: 'Type',
    cell: (finding) => findingTypeLabel(finding.policy, finding.type),
  },
  { id: 'name', header: 'Name', cell: (finding) => finding.name ?? EMPTY_VALUE },
  { id: 'match', header: 'Match', cell: (finding) => finding.match ?? EMPTY_VALUE },
  { id: 'action', header: 'Action', cell: (finding) => findingActionLabel(finding.action) },
  { id: 'details', header: 'Details', cell: findingDetails },
];

function TestResult({ result }: { result: ApplyGuardrailResult }) {
  const intervened = result.action === INTERVENED;
  return (
    <SpaceBetween size="m">
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Guardrail action',
            value: (
              <StatusIndicator type={intervened ? 'warning' : 'success'}>
                {intervened ? 'Intervened' : 'No action'}
              </StatusIndicator>
            ),
          },
          { label: 'Action reason', value: result.actionReason ?? EMPTY_VALUE },
          {
            label: 'Output',
            value: result.outputs.length > 0 ? result.outputs.join('\n') : EMPTY_VALUE,
          },
        ]}
      />
      <Table
        variant="embedded"
        items={result.findings}
        columnDefinitions={FINDING_COLUMNS}
        wrapLines
        ariaLabels={{ tableLabel: 'Assessments' }}
        header={
          <Header variant="h3" counter={`(${result.findings.length})`}>
            Assessments
          </Header>
        }
        empty={<Box color="text-body-secondary">No policy found anything in the text.</Box>}
      />
    </SpaceBetween>
  );
}

interface TestErrors {
  text?: string;
  groundingSource?: string;
  query?: string;
}

/**
 * The details page's "Test" panel (ApplyGuardrail), built without a capture. A version with a
 * contextual grounding check needs a grounding source and a query; the emulator refuses the
 * call without them, as AWS does.
 */
export function GuardrailTestPanel({ guardrail }: { guardrail: Guardrail }) {
  const reportError = useReportError();
  const versions = useGuardrailVersions(guardrail.id);
  const [version, setVersion] = useState(DRAFT_VERSION);
  const isDraft = version === DRAFT_VERSION;
  const versionQuery = useGuardrailVersion(guardrail.id, version, !isDraft);
  const tested = isDraft ? guardrail : versionQuery.data;
  const needsGrounding = (tested?.contextualGrounding ?? null) !== null;
  const [source, setSource] = useState<GuardrailSource>('INPUT');
  const [text, setText] = useState('');
  const [groundingSource, setGroundingSource] = useState('');
  const [query, setQuery] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const apply = useApplyGuardrail(guardrail.id);

  const versionOptions: SelectProps.Option[] = [
    { value: DRAFT_VERSION, label: versionLabel(DRAFT_VERSION) },
    ...(versions.data ?? []).map((item) => ({
      value: item.version,
      label: versionLabel(item.version),
    })),
  ];
  const errors: TestErrors = {
    text: text.trim() ? undefined : 'Enter the text to test.',
    groundingSource:
      needsGrounding && !groundingSource.trim() ? 'Enter the grounding source.' : undefined,
    query: needsGrounding && !query.trim() ? 'Enter the query.' : undefined,
  };
  const shownErrors: TestErrors = hasSubmitted ? errors : {};

  function run(): void {
    setHasSubmitted(true);
    if (errors.text || errors.groundingSource || errors.query) return;
    apply.mutate(
      {
        source,
        version,
        text,
        groundingSource: needsGrounding ? groundingSource : undefined,
        query: needsGrounding ? query : undefined,
      },
      { onError: (error) => reportError(error, 'Failed to test guardrail') },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Run the guardrail on a prompt or a model response and see what each policy finds."
        >
          Test
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween direction="horizontal" size="l">
          <FormField label="Guardrail version">
            <Select
              selectedOption={
                versionOptions.find((option) => option.value === version) ??
                versionOptions[0] ??
                null
              }
              options={versionOptions}
              onChange={({ detail }) => setVersion(detail.selectedOption.value ?? DRAFT_VERSION)}
            />
          </FormField>
          <FormField label="Source">
            <RadioGroup
              value={source}
              items={SOURCE_ITEMS}
              onChange={({ detail }) => setSource(detail.value as GuardrailSource)}
            />
          </FormField>
        </SpaceBetween>
        {needsGrounding && (
          <SpaceBetween size="l">
            <FormField
              label="Grounding source"
              description="The reference text the contextual grounding check compares the text with."
              errorText={shownErrors.groundingSource}
            >
              <Textarea
                value={groundingSource}
                onChange={({ detail }) => setGroundingSource(detail.value)}
              />
            </FormField>
            <FormField
              label="Query"
              description="The user's question the text answers."
              errorText={shownErrors.query}
            >
              <Textarea value={query} onChange={({ detail }) => setQuery(detail.value)} />
            </FormField>
          </SpaceBetween>
        )}
        <FormField label="Text to test" errorText={shownErrors.text}>
          <Textarea
            value={text}
            placeholder={source === 'INPUT' ? 'Enter a prompt' : 'Enter a model response'}
            onChange={({ detail }) => setText(detail.value)}
          />
        </FormField>
        <DoubleClickGuard>
          <Button variant="primary" loading={apply.isPending} onClick={run}>
            Run
          </Button>
        </DoubleClickGuard>
        {apply.data && <TestResult result={apply.data} />}
      </SpaceBetween>
    </Container>
  );
}
