import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { CopyableValue } from '../../../../components/CopyableValue';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { externalPaths } from '../external-paths';
import {
  formatCompatibilities,
  formatCpuUnits,
  formatMemoryMib,
  formatOperatingSystem,
  roleNameOfArn,
} from '../task-definitions-format';
import type { TaskDefinition } from '../task-definitions-types';

function RoleLink({ arn }: { arn: string | undefined }) {
  if (!arn) return <>{EMPTY_VALUE}</>;
  const roleName = roleNameOfArn(arn);
  return <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>;
}

/** The revision's "Overview" (built without a capture). */
export function OverviewContainer({ taskDefinition }: { taskDefinition: TaskDefinition }) {
  const arn = taskDefinition.taskDefinitionArn ?? '';
  return (
    <Container header={<Header variant="h2">Overview</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'ARN',
            value: arn ? <CopyableValue label="ARN" value={arn} /> : EMPTY_VALUE,
          },
          { label: 'Status', value: taskDefinition.status ?? EMPTY_VALUE },
          { label: 'Time created', value: formatDateTime(taskDefinition.registeredAt) },
          {
            label: 'App environment',
            value: formatCompatibilities(taskDefinition.requiresCompatibilities),
          },
          {
            label: 'Operating system/Architecture',
            value: formatOperatingSystem(taskDefinition.runtimePlatform),
          },
          { label: 'Network mode', value: taskDefinition.networkMode ?? EMPTY_VALUE },
          {
            label: 'Task size',
            value: (
              <>
                <Box variant="span">CPU: {formatCpuUnits(taskDefinition.cpu)}</Box>
                <br />
                <Box variant="span">Memory: {formatMemoryMib(taskDefinition.memory)}</Box>
              </>
            ),
          },
          { label: 'Task role', value: <RoleLink arn={taskDefinition.taskRoleArn} /> },
          {
            label: 'Task execution role',
            value: <RoleLink arn={taskDefinition.executionRoleArn} />,
          },
          {
            label: 'Fault injection',
            value: taskDefinition.enableFaultInjection ? (
              <StatusIndicator type="success">Turned on</StatusIndicator>
            ) : (
              <StatusIndicator type="stopped">Turned off</StatusIndicator>
            ),
          },
        ]}
      />
    </Container>
  );
}
