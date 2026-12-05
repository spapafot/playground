import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { lambdaFunctionName } from '../secretsmanager-format';
import { useLambdaFunctions } from '../secretsmanager-queries';
import type { RotationDraft, RotationErrors, ScheduleMode, TimeUnit } from '../rotation-form';

const TIME_UNIT_OPTIONS: SelectProps.Option[] = [
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
];

interface RotationFieldsProps {
  draft: RotationDraft;
  onChange: (draft: RotationDraft) => void;
  /** Shown once the user tried to go on; see validateRotationDraft. */
  errors: RotationErrors;
}

/**
 * Step 3's "Configure automatic rotation" and "Rotation function" containers (capture 09),
 * shared with the secret page's Edit rotation modal. Every field is disabled while rotation is
 * off, as captured.
 */
export function RotationFields({ draft, onChange, errors }: RotationFieldsProps) {
  const disabled = !draft.enabled;

  function update(changes: Partial<RotationDraft>): void {
    onChange({ ...draft, ...changes });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Configure automatic rotation" />}
            description="Configure AWS Secrets Manager to rotate this secret automatically."
          >
            Configure automatic rotation
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Toggle
            checked={draft.enabled}
            onChange={({ detail }) => update({ enabled: detail.checked })}
          >
            Automatic rotation
          </Toggle>
          <FormField
            label="Rotation schedule"
            info={<InfoLink topic="Rotation schedule" />}
            stretch
          >
            <SpaceBetween size="m">
              <RadioGroup
                value={draft.mode}
                onChange={({ detail }) => update({ mode: detail.value as ScheduleMode })}
                items={[
                  { value: 'builder', label: 'Schedule expression builder', disabled },
                  { value: 'expression', label: 'Schedule expression', disabled },
                ]}
              />
              {draft.mode === 'builder' ? (
                <SpaceBetween direction="horizontal" size="m">
                  <FormField label="Time unit">
                    <Select
                      selectedOption={
                        TIME_UNIT_OPTIONS.find((option) => option.value === draft.timeUnit) ?? null
                      }
                      options={TIME_UNIT_OPTIONS}
                      disabled={disabled}
                      onChange={({ detail }) =>
                        update({ timeUnit: (detail.selectedOption.value ?? 'hours') as TimeUnit })
                      }
                    />
                  </FormField>
                  <FormField
                    label={draft.timeUnit === 'hours' ? 'Hours' : 'Days'}
                    errorText={errors.every}
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={draft.every}
                      disabled={disabled}
                      ariaLabel={draft.timeUnit === 'hours' ? 'Every N hours' : 'Every N days'}
                      onChange={({ detail }) => update({ every: detail.value })}
                    />
                  </FormField>
                </SpaceBetween>
              ) : (
                <FormField
                  label="Schedule expression"
                  constraintText="For example rate(10 days) or cron(0 8 ? * MON *)."
                  errorText={errors.expression}
                >
                  <Input
                    value={draft.expression}
                    disabled={disabled}
                    onChange={({ detail }) => update({ expression: detail.value })}
                  />
                </FormField>
              )}
              <FormField
                label={
                  <>
                    Window duration - <i>optional</i>
                  </>
                }
                constraintText="Enter the time in hours."
                errorText={errors.windowHours}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={draft.windowHours}
                  disabled={disabled}
                  onChange={({ detail }) => update({ windowHours: detail.value })}
                />
              </FormField>
              <Checkbox
                checked={draft.rotateImmediately}
                disabled={disabled}
                onChange={({ detail }) => update({ rotateImmediately: detail.checked })}
              >
                Rotate immediately when the secret is stored. The next rotation will begin on your
                schedule.
              </Checkbox>
            </SpaceBetween>
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Rotation function" />}>
            Rotation function
          </Header>
        }
      >
        <RotationFunctionField
          value={draft.lambdaArn}
          disabled={disabled}
          errorText={errors.lambdaArn}
          onChange={(lambdaArn) => update({ lambdaArn })}
        />
      </Container>
    </SpaceBetween>
  );
}

interface RotationFunctionFieldProps {
  value: string;
  disabled: boolean;
  errorText?: string;
  onChange: (lambdaArn: string) => void;
}

function RotationFunctionField({
  value,
  disabled,
  errorText,
  onChange,
}: RotationFunctionFieldProps) {
  const functions = useLambdaFunctions();
  const options: SelectProps.Option[] = (functions.data ?? []).map((fn) => ({
    value: fn.functionArn,
    label: fn.functionName,
  }));
  // A function that is gone (or not loaded yet) still shows what is set
  const selectedOption = value
    ? (options.find((option) => option.value === value) ?? {
        value,
        label: lambdaFunctionName(value),
      })
    : null;

  return (
    <FormField
      label="Lambda rotation function"
      info={<InfoLink topic="Lambda rotation function" />}
      description="Choose a Lambda function that can rotate this secret."
      constraintText="The function needs a resource-based policy that lets secretsmanager.amazonaws.com invoke it, and an execution role that can call Secrets Manager."
      errorText={errorText}
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Select
          selectedOption={selectedOption}
          options={options}
          placeholder="Choose a Lambda function"
          ariaLabel="Lambda rotation function"
          filteringType="auto"
          disabled={disabled}
          statusType={functions.isPending ? 'loading' : functions.error ? 'error' : 'finished'}
          loadingText="Loading Lambda functions"
          errorText={
            functions.error
              ? `Failed to load Lambda functions: ${functions.error.message}`
              : undefined
          }
          recoveryText="Retry"
          empty="No Lambda functions"
          onLoadItems={() => {
            if (functions.error) void functions.refetch();
          }}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        />
        <Button
          iconName="refresh"
          variant="icon"
          ariaLabel="Refresh Lambda functions"
          disabled={disabled}
          loading={functions.isFetching}
          onClick={() => void functions.refetch()}
        />
        <Button
          href={lambdaPaths.createFunction}
          target="_blank"
          iconName="external"
          iconAlign="right"
          disabled={disabled}
        >
          Create function
        </Button>
      </SpaceBetween>
    </FormField>
  );
}
