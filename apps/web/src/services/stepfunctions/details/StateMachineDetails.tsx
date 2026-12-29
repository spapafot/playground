import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatEnabled } from '../../../utils/format';
import { EncryptionValue } from '../EncryptionValue';
import { IamRoleValue } from '../IamRoleValue';
import {
  formatTime,
  stateMachineStatusLabel,
  stateMachineTypeLabel,
} from '../stepfunctions-format';
import type { StateMachineDetail } from '../stepfunctions-types';

const COLUMNS = 2;

export function StateMachineDetails({ stateMachine }: { stateMachine: StateMachineDetail }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Arn', value: <CopyableValue label="ARN" value={stateMachine.arn} /> },
              { label: 'IAM role ARN', value: <IamRoleValue roleArn={stateMachine.roleArn} /> },
              { label: 'Encryption', value: <EncryptionValue kmsKeyId={stateMachine.kmsKeyId} /> },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Type', value: stateMachineTypeLabel(stateMachine.type) },
              { label: 'Status', value: stateMachineStatusLabel(stateMachine.status) },
              { label: 'Creation date', value: formatTime(stateMachine.createdAt) },
              { label: 'X-Ray tracing', value: formatEnabled(stateMachine.isTracingEnabled) },
            ],
          },
        ]}
      />
    </Container>
  );
}
