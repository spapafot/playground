import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import type { QualityReport } from '../safeguards-types';

const NONE = 'None';

function listOrNone(values: string[]) {
  if (values.length === 0) return NONE;
  return (
    <ul>
      {values.map((value) => (
        <li key={value}>{value}</li>
      ))}
    </ul>
  );
}

/** A completed build's report on its definition; built without a capture. */
export function QualityReportSection({ report }: { report: QualityReport }) {
  return (
    <Container
      header={
        <Header variant="h2" description="What to check in the definition that this build made.">
          Quality report
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Types', value: report.typeCount },
          { label: 'Variables', value: report.variableCount },
          { label: 'Rules', value: report.ruleCount },
          { label: 'Conflicting rules', value: listOrNone(report.conflictingRules) },
          { label: 'Unused types', value: listOrNone(report.unusedTypes) },
          {
            label: 'Unused type values',
            value: listOrNone(
              report.unusedTypeValues.map(({ typeName, valueName }) => `${typeName}: ${valueName}`),
            ),
          },
          { label: 'Unused variables', value: listOrNone(report.unusedVariables) },
          {
            label: 'Disjoint rule sets',
            value: listOrNone(report.disjointRuleSets.map(({ rules }) => rules.join(', '))),
          },
        ]}
      />
    </Container>
  );
}
