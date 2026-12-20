import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';

import type { UsagePlanFormErrors, UsagePlanFormValues } from './usage-plan-form-model';
import { QUOTA_PERIODS, type QuotaPeriod } from './usage-plans-types';

const PERIOD_OPTIONS = QUOTA_PERIODS.map((period) => ({
  value: period,
  label: `Requests per ${period.toLowerCase()}`,
}));

interface UsagePlanFieldsProps {
  values: UsagePlanFormValues;
  errors: UsagePlanFormErrors;
  onChange: (changes: Partial<UsagePlanFormValues>) => void;
}

/** The plan's details, throttling and quota containers of the create and edit pages. */
export function UsagePlanFields({ values, errors, onChange }: UsagePlanFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Usage plan details</Header>}>
        <SpaceBetween size="l">
          <FormField label="Name" errorText={errors.name}>
            <Input
              value={values.name}
              ariaLabel="Name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            errorText={errors.description}
          >
            <Textarea
              value={values.description}
              ariaLabel="Description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Limits each API key of the plan to a steady rate with short bursts. Callers over the limit get 429 Too Many Requests."
          >
            Throttling
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Toggle
            checked={values.throttleEnabled}
            onChange={({ detail }) => onChange({ throttleEnabled: detail.checked })}
          >
            Enable throttling
          </Toggle>
          {values.throttleEnabled && (
            <ColumnLayout columns={2}>
              <FormField
                label="Rate"
                constraintText="Requests per second."
                errorText={errors.rateLimit}
              >
                <Input
                  value={values.rateLimit}
                  inputMode="decimal"
                  ariaLabel="Rate"
                  onChange={({ detail }) => onChange({ rateLimit: detail.value })}
                />
              </FormField>
              <FormField label="Burst" constraintText="Requests." errorText={errors.burstLimit}>
                <Input
                  value={values.burstLimit}
                  inputMode="numeric"
                  ariaLabel="Burst"
                  onChange={({ detail }) => onChange({ burstLimit: detail.value })}
                />
              </FormField>
            </ColumnLayout>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Limits the requests of each API key in a day, week or month."
          >
            Quota
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Toggle
            checked={values.quotaEnabled}
            onChange={({ detail }) => onChange({ quotaEnabled: detail.checked })}
          >
            Enable quota
          </Toggle>
          {values.quotaEnabled && (
            <ColumnLayout columns={2}>
              <FormField label="Requests" errorText={errors.quotaLimit}>
                <Input
                  value={values.quotaLimit}
                  inputMode="numeric"
                  ariaLabel="Requests"
                  onChange={({ detail }) => onChange({ quotaLimit: detail.value })}
                />
              </FormField>
              <FormField label="Period">
                <Select
                  selectedOption={
                    PERIOD_OPTIONS.find((option) => option.value === values.quotaPeriod) ?? null
                  }
                  options={PERIOD_OPTIONS}
                  ariaLabel="Period"
                  onChange={({ detail }) =>
                    onChange({ quotaPeriod: detail.selectedOption.value as QuotaPeriod })
                  }
                />
              </FormField>
            </ColumnLayout>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
