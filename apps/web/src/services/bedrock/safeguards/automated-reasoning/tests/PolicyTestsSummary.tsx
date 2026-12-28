import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import MixedLineBarChart from '@cloudscape-design/components/mixed-line-bar-chart';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../../../config';
import { testResultLabel } from '../../safeguards-format';
import { passRateText, runResultCounts } from './policy-test-format';
import type { PolicyTestWithResult } from './policy-tests-types';

const CHARTED_RESULTS = ['SATISFIABLE', 'VALID', 'INVALID'];
const CHART_HEIGHT_PX = 60;
/** The axis of the console; more tests make it longer. */
const MIN_AXIS_LENGTH = 10;

function SummaryNumber({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box variant="awsui-value-large">{value}</Box>
    </div>
  );
}

/** How many of the tests that expect one result passed and failed. */
function ResultChart({
  expectedResult,
  tests,
}: {
  expectedResult: string;
  tests: readonly PolicyTestWithResult[];
}) {
  const label = testResultLabel(expectedResult);
  const { passed, failed } = runResultCounts(
    tests.filter((test) => test.expectedResult === expectedResult),
  );
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <MixedLineBarChart
        horizontalBars
        hideFilter
        hideLegend
        height={CHART_HEIGHT_PX}
        ariaLabel={`${label}: ${passed} passed, ${failed} failed`}
        xScaleType="categorical"
        xDomain={['Passed', 'Failed']}
        yDomain={[0, Math.max(MIN_AXIS_LENGTH, passed, failed)]}
        series={[
          {
            type: 'bar',
            title: 'Passed',
            color: 'var(--playground-color-status-success)',
            data: [{ x: 'Passed', y: passed }],
          },
          {
            type: 'bar',
            title: 'Failed',
            color: 'var(--playground-color-status-error)',
            data: [{ x: 'Failed', y: failed }],
          },
        ]}
      />
    </div>
  );
}

interface PolicyTestsSummaryProps {
  tests: readonly PolicyTestWithResult[];
  /** Undefined while the annotations are read. */
  annotationCount: number | undefined;
}

/** "Summary" above the tests of a policy. */
export function PolicyTestsSummary({ tests, annotationCount }: PolicyTestsSummaryProps) {
  return (
    <ExpandableSection variant="container" headerText="Summary" defaultExpanded>
      <SpaceBetween size="l">
        <ColumnLayout columns={3} variant="text-grid">
          <SummaryNumber label="Total pass rate" value={passRateText(tests)} />
          <SummaryNumber label="Total tests" value={String(tests.length)} />
          <SummaryNumber label="Annotations" value={String(annotationCount ?? EMPTY_VALUE)} />
        </ColumnLayout>
        <ColumnLayout columns={3} variant="text-grid">
          {CHARTED_RESULTS.map((expectedResult) => (
            <ResultChart key={expectedResult} expectedResult={expectedResult} tests={tests} />
          ))}
        </ColumnLayout>
      </SpaceBetween>
    </ExpandableSection>
  );
}
