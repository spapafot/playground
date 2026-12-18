import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ServiceRoleField } from '../../../../components/ServiceRoleField';
import { validateTags } from '../../../../utils/tags';
import { CreateTagsSection } from '../../shared/CreateTagsSection';
import { BATCH_ROLE_SERVICE_ID } from '../batch-jobs-queries';
import type { ReportScope } from '../batch-jobs-types';
import type { BatchJobStepProps } from './batch-job-form';

const BATCH_PRINCIPAL = 'batchoperations.s3.amazonaws.com';

export function OptionsStep({
  form,
  errors,
  showErrors,
  onChange,
  defaultRoleName,
}: BatchJobStepProps & { defaultRoleName: string }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Additional options</Header>}>
        <SpaceBetween size="l">
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
          >
            <Input
              ariaLabel="Description"
              value={form.description}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          <FormField
            label="Priority"
            description="Higher numbers indicate higher priority."
            errorText={errors.priority}
          >
            <Input
              inputMode="numeric"
              value={form.priority}
              onChange={({ detail }) => onChange({ priority: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Completion report</Header>}>
        <SpaceBetween size="l">
          <Checkbox
            checked={form.hasReport}
            onChange={({ detail }) => onChange({ hasReport: detail.checked })}
          >
            Generate completion report
          </Checkbox>
          {form.hasReport && (
            <SpaceBetween size="l">
              <FormField label="Completion report scope">
                <RadioGroup
                  value={form.reportScope}
                  onChange={({ detail }) => onChange({ reportScope: detail.value as ReportScope })}
                  items={[
                    { value: 'FailedTasksOnly', label: 'Failed tasks only' },
                    { value: 'AllTasks', label: 'All tasks' },
                  ]}
                />
              </FormField>
              <FormField label="Path to completion report destination" errorText={errors.reportUri}>
                <Input
                  value={form.reportUri}
                  placeholder="s3://bucket/prefix"
                  onChange={({ detail }) => onChange({ reportUri: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The job assumes this role. A new role trusts S3 Batch Operations and has no permission policy, because the emulator does not check one."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={form.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors.role}
          serviceId={BATCH_ROLE_SERVICE_ID}
          servicePrincipal={BATCH_PRINCIPAL}
        />
      </Container>
      <CreateTagsSection
        resourceLabel="jobs"
        tags={form.tags}
        keyErrors={showErrors ? validateTags(form.tags) : []}
        onChange={(tags) => onChange({ tags })}
      />
    </SpaceBetween>
  );
}
