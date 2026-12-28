import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { testResultLabel } from '../safeguards-format';
import { useBuildResults } from '../safeguards-queries';
import type { PolicyScenario } from '../safeguards-types';
import { AnnotationsSection } from './annotations/AnnotationsSection';
import { DefinitionTables } from './DefinitionTables';
import { QualityReportSection } from './QualityReportSection';
import { SourceDocuments } from './SourceDocuments';

const SCENARIO_COLUMNS: TableProps.ColumnDefinition<PolicyScenario>[] = [
  {
    id: 'scenario',
    header: 'Scenario',
    cell: (scenario) => scenario.alternateExpression,
    isRowHeader: true,
  },
  {
    id: 'expression',
    header: 'SMT-LIB',
    cell: (scenario) => <Box variant="code">{scenario.expression}</Box>,
  },
  { id: 'rules', header: 'Rules', cell: (scenario) => scenario.ruleIds.join(', ') },
  {
    id: 'expectedResult',
    header: 'Expected result',
    cell: (scenario) => testResultLabel(scenario.expectedResult),
  },
];

interface BuildProps {
  policyId: string;
  workflowId: string;
}

/** What a completed build made; built without a capture. */
export function BuildResultsSections({ policyId, workflowId }: BuildProps) {
  const { data: results, error, isPending, refetch } = useBuildResults(policyId, workflowId, true);
  if (isNotFound(error)) return <Box>This build has no results.</Box>;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="build results"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading build results" />;
  return (
    <SpaceBetween size="l">
      {results.qualityReport && <QualityReportSection report={results.qualityReport} />}
      {results.scenarios && (
        <Table
          items={results.scenarios}
          columnDefinitions={SCENARIO_COLUMNS}
          wrapLines
          ariaLabels={{ tableLabel: 'Scenarios' }}
          header={
            <Header
              counter={`(${results.scenarios.length})`}
              description="Situations that the rules allow, to check whether the rules are right."
            >
              Scenarios
            </Header>
          }
          empty={
            <Box textAlign="center" color="inherit">
              <b>No scenarios</b>
            </Box>
          }
        />
      )}
      {results.definition && (
        <Container
          header={
            <Header variant="h2" description="The types, variables and rules that the build made.">
              Definition
            </Header>
          }
        >
          <DefinitionTables definition={results.definition} />
        </Container>
      )}
      {results.sourceDocuments.length > 0 && (
        <Container header={<Header variant="h2">Source document</Header>}>
          <SourceDocuments
            policyId={policyId}
            workflowId={workflowId}
            documents={results.sourceDocuments}
          />
        </Container>
      )}
      <AnnotationsSection
        policyId={policyId}
        workflowId={workflowId}
        rules={results.definition?.rules ?? []}
      />
    </SpaceBetween>
  );
}
