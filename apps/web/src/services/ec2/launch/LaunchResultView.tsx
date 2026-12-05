import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { Fragment } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { ec2Paths } from '../ec2-paths';
import type { LaunchResult, LaunchStepStatus } from './launch-types';

const STATUS_DISPLAY: Record<LaunchStepStatus, { type: StatusIndicatorProps.Type; text: string }> =
  {
    succeeded: { type: 'success', text: 'Succeeded' },
    skipped: { type: 'stopped', text: 'Skipped' },
    failed: { type: 'error', text: 'Failed' },
  };

interface LaunchResultViewProps {
  result: LaunchResult;
  onViewInstances: () => void;
  onLaunchAnother: () => void;
}

/** The page the console shows after "Launch instance": the outcome and its launch log. */
export function LaunchResultView({
  result,
  onViewInstances,
  onLaunchAnother,
}: LaunchResultViewProps) {
  const isSingle = result.instanceIds.length === 1;
  return (
    <SpaceBetween size="l">
      <Header variant="h1">Launch an instance</Header>
      <Alert type="success" header="Success">
        Successfully initiated launch of {isSingle ? 'instance' : 'instances'} (
        {result.instanceIds.map((instanceId, index) => (
          <Fragment key={instanceId}>
            {index > 0 && ', '}
            <RouterLink href={ec2Paths.instance(instanceId)}>{instanceId}</RouterLink>
          </Fragment>
        ))}
        )
      </Alert>
      <ExpandableSection variant="container" headerText="Launch log" defaultExpanded>
        <Table
          variant="embedded"
          items={result.steps}
          trackBy="name"
          columnDefinitions={[
            { id: 'name', header: 'Step', cell: (step) => step.name, isRowHeader: true },
            {
              id: 'status',
              header: 'Status',
              cell: (step) => (
                <StatusIndicator type={STATUS_DISPLAY[step.status].type}>
                  {STATUS_DISPLAY[step.status].text}
                </StatusIndicator>
              ),
            },
            { id: 'message', header: 'Details', cell: (step) => step.message ?? '-' },
          ]}
        />
      </ExpandableSection>
      <Box float="right">
        <SpaceBetween direction="horizontal" size="xs">
          <Button onClick={onLaunchAnother}>Launch another instance</Button>
          <Button variant="primary" onClick={onViewInstances}>
            View all instances
          </Button>
        </SpaceBetween>
      </Box>
    </SpaceBetween>
  );
}
