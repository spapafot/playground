import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { TagsEditor } from '../../../components/TagsEditor';
import { CustomKeyField } from '../components/CustomKeyField';
import { OptionalLabel } from '../components/OptionalLabel';
import { toKeyErrors } from '../eventbridge-tags';
import { PIPE_LOG_LEVEL_LABELS } from './pipe-labels';
import {
  PIPE_ROLE_NAME_PREFIX,
  type PipeFormValues,
  pipeLogGroupName,
  type PipeLoggingDraft,
  type PipeSettingsErrors,
} from './pipe-form-model';

const LOG_LEVEL_OPTIONS = Object.entries(PIPE_LOG_LEVEL_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface PipeSettingsStepProps {
  mode: 'create' | 'edit';
  values: PipeFormValues;
  errors: PipeSettingsErrors;
  onChange: (changes: Partial<PipeFormValues>) => void;
}

function LoggingFields({ values, errors, onChange }: Omit<PipeSettingsStepProps, 'mode'>) {
  const { logging } = values;
  const change = (changes: Partial<PipeLoggingDraft>) =>
    onChange({ logging: { ...logging, ...changes } });
  return (
    <SpaceBetween size="l">
      <FormField label="Log level">
        <Select
          selectedOption={LOG_LEVEL_OPTIONS.find(({ value }) => value === logging.level) ?? null}
          options={LOG_LEVEL_OPTIONS}
          onChange={({ detail }) =>
            change({ level: detail.selectedOption.value as PipeLoggingDraft['level'] })
          }
        />
      </FormField>
      {logging.level !== 'OFF' && (
        <FormField
          label={<OptionalLabel>CloudWatch log group</OptionalLabel>}
          description="Created when it doesn't exist. The execution role must be allowed to write to it."
          errorText={errors.logGroupName}
        >
          <Input
            value={logging.logGroupName}
            placeholder={pipeLogGroupName({ ...values, logging: { ...logging, logGroupName: '' } })}
            onChange={({ detail }) => change({ logGroupName: detail.value })}
          />
        </FormField>
      )}
      {logging.level !== 'OFF' && (
        <Checkbox
          checked={logging.includesExecutionData}
          description="Adds the records, requests and responses to the log."
          onChange={({ detail }) => change({ includesExecutionData: detail.checked })}
        >
          Include execution data
        </Checkbox>
      )}
    </SpaceBetween>
  );
}

export function PipeSettingsStep({ mode, values, errors, onChange }: PipeSettingsStepProps) {
  const [defaultRoleName] = useState(() =>
    values.role.mode === 'new' ? values.role.roleName : suggestRoleName(PIPE_ROLE_NAME_PREFIX),
  );
  return (
    <SpaceBetween size="l">
      {mode === 'create' && (
        <Container header={<Header variant="h2">Activation</Header>}>
          <Toggle
            checked={values.startsImmediately}
            description="A stopped pipe leaves the records in the source."
            onChange={({ detail }) => onChange({ startsImmediately: detail.checked })}
          >
            Start the pipe when it is created
          </Toggle>
        </Container>
      )}
      <Container
        header={
          <Header
            variant="h2"
            description="EventBridge Pipes uses this role to read the source and to call the enrichment and the target. A new role is allowed to use the resources of this pipe. Nothing moves when an existing role lacks a permission."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          defaultRoleName={defaultRoleName}
          serviceId="eventbridge"
          servicePrincipal="pipes.amazonaws.com"
          errorText={errors.role}
          onChange={(role) => onChange({ role })}
        />
      </Container>
      <Container header={<Header variant="h2">Encryption</Header>}>
        <CustomKeyField
          value={values.kmsKeyArn}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      </Container>
      <Container header={<Header variant="h2">Logs</Header>}>
        <LoggingFields values={values} errors={errors} onChange={onChange} />
      </Container>
      {mode === 'create' && (
        <Container
          header={
            <Header variant="h2">
              <OptionalLabel>Tags</OptionalLabel>
            </Header>
          }
        >
          <TagsEditor
            tags={values.tags}
            keyErrors={toKeyErrors(errors.tags)}
            onChange={(tags) => onChange({ tags })}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}
