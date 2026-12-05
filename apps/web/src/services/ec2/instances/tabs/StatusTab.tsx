import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { InfoLink } from '../../../../components/InfoLink';
import { MISSING_VALUE } from '../../ec2-format';
import type { InstanceDetail } from '../instances-types';

interface CheckPresentation {
  type: StatusIndicatorProps.Type;
  text: string;
}

/** DescribeInstanceStatus values in the console's words; "-" when the check does not apply. */
export function presentCheck(
  status: string | null | undefined,
  checkName: 'System' | 'Instance',
): CheckPresentation | null {
  switch (status) {
    case 'ok':
      return { type: 'success', text: `${checkName} reachability check passed` };
    case 'initializing':
      return { type: 'pending', text: 'Initializing' };
    case 'impaired':
      return { type: 'error', text: `${checkName} reachability check failed` };
    case 'insufficient-data':
      return { type: 'info', text: 'Insufficient data' };
    default:
      return null;
  }
}

function CheckValue({ check }: { check: CheckPresentation | null }) {
  if (!check) return <>{MISSING_VALUE}</>;
  return <StatusIndicator type={check.type}>{check.text}</StatusIndicator>;
}

/** Status checks only: the emulator has no CloudWatch alarms or metrics for instances. */
export function StatusTab({ instance }: { instance: InstanceDetail }) {
  const isRunning = instance.state === 'running';
  const system = isRunning ? presentCheck(instance.statusChecks?.systemStatus, 'System') : null;
  const instanceCheck = isRunning
    ? presentCheck(instance.statusChecks?.instanceStatus, 'Instance')
    : null;
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Status checks" />}
          description={`Status checks detect problems that may impair ${instance.instanceId} from running your applications.`}
        >
          Status checks
        </Header>
      }
    >
      <ColumnLayout columns={2} variant="text-grid">
        <SpaceBetween size="xxs">
          <Box variant="awsui-key-label">System status</Box>
          <CheckValue check={system} />
        </SpaceBetween>
        <SpaceBetween size="xxs">
          <Box variant="awsui-key-label">Instance status</Box>
          <CheckValue check={instanceCheck} />
        </SpaceBetween>
      </ColumnLayout>
    </Container>
  );
}
