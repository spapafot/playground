import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { CustomKeyField } from '../components/CustomKeyField';
import { DeliverySettingsFields } from '../targets/DeliverySettingsFields';
import {
  ROLE_NAME_PREFIX,
  type ScheduleFormValues,
  type ScheduleSettingsErrors,
} from './schedule-form-model';

interface ScheduleSettingsStepProps {
  values: ScheduleFormValues;
  errors: ScheduleSettingsErrors;
  onChange: (changes: Partial<ScheduleFormValues>) => void;
}

export function ScheduleSettingsStep({ values, errors, onChange }: ScheduleSettingsStepProps) {
  const [defaultRoleName] = useState(() =>
    values.role.mode === 'new' ? values.role.roleName : suggestRoleName(ROLE_NAME_PREFIX),
  );

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Schedule state</Header>}>
        <SpaceBetween size="l">
          <Toggle
            checked={values.enabled}
            description="A disabled schedule doesn't invoke its target."
            onChange={({ detail }) => onChange({ enabled: detail.checked })}
          >
            Enable schedule
          </Toggle>
          <Checkbox
            checked={values.deletesAfterCompletion}
            description="Deletes a one-time schedule after it ran, or a recurring one after its end date."
            onChange={({ detail }) => onChange({ deletesAfterCompletion: detail.checked })}
          >
            Delete the schedule after its completion
          </Checkbox>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Retry policy and dead-letter queue (DLQ)</Header>}>
        <DeliverySettingsFields
          value={values.delivery}
          errors={errors.delivery}
          onChange={(delivery) => onChange({ delivery })}
          deadLetterQueueDescription="The execution role must be allowed to send messages to the queue."
        />
      </Container>
      <Container header={<Header variant="h2">Encryption</Header>}>
        <CustomKeyField
          usesCustomKey={values.usesCustomKey}
          value={values.kmsKeyArn}
          errorText={errors.kmsKey}
          onUsesCustomKeyChange={(usesCustomKey) => onChange({ usesCustomKey })}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="EventBridge Scheduler uses this role to invoke the target. A new role is allowed to reach the target and the dead-letter queue of this schedule. Nothing is delivered when an existing role lacks that permission."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          defaultRoleName={defaultRoleName}
          serviceId="eventbridge"
          servicePrincipal="scheduler.amazonaws.com"
          errorText={errors.role}
          onChange={(role) => onChange({ role })}
        />
      </Container>
    </SpaceBetween>
  );
}
