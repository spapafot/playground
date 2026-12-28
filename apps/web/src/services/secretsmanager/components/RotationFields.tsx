import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { lambdaFunctionName } from '../secretsmanager-format';
import { useLambdaFunctions } from '../secretsmanager-queries';
import type { RotationDraft, RotationErrors, ScheduleMode } from '../rotation-form';
import { RotationStrategyField } from './RotationStrategyField';
import { ScheduleBuilderFields } from './ScheduleBuilderFields';
import './rotation-fields.css';

const SCHEDULE_MODE_COLUMNS = 2;

interface RotationFieldsProps {
  draft: RotationDraft;
  onChange: (draft: RotationDraft) => void;
  /** Shown once the user tried to go on; see validateRotationDraft. */
  errors: RotationErrors;
  /** The wizard has "Info" links; the dialog, which would cover the help panel, has none. */
  hasInfoLinks?: boolean;
  /** Only for the secret of a database: who changes its password. */
  strategy?: {
    /** The secret that rotates, once it is stored. */
    secretArn?: string;
    /** What the save does to the value of the secret. */
    note?: string;
  };
}

/**
 * The containers "Configure automatic rotation", "Rotation schedule" and "Rotation function" of the
 * store wizard, shared with the secret page's dialog. Every field is disabled while rotation is
 * off, as captured.
 */
export function RotationFields({
  draft,
  onChange,
  errors,
  hasInfoLinks = false,
  strategy,
}: RotationFieldsProps) {
  const disabled = !draft.enabled;
  const infoLink = (topic: string) => (hasInfoLinks ? <InfoLink topic={topic} /> : undefined);

  function update(changes: Partial<RotationDraft>): void {
    onChange({ ...draft, ...changes });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={infoLink('Configure automatic rotation')}
            description="Configure AWS Secrets Manager to rotate this secret automatically."
          >
            Configure automatic rotation
          </Header>
        }
      >
        <Toggle
          checked={draft.enabled}
          onChange={({ detail }) => update({ enabled: detail.checked })}
        >
          Automatic rotation
        </Toggle>
      </Container>
      <Container
        header={
          <Header variant="h2" info={infoLink('Rotation schedule')}>
            Rotation schedule
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Tiles
            ariaLabel="Rotation schedule"
            columns={SCHEDULE_MODE_COLUMNS}
            value={draft.mode}
            onChange={({ detail }) => update({ mode: detail.value as ScheduleMode })}
            items={[
              { value: 'builder', label: 'Schedule expression builder', disabled },
              { value: 'expression', label: 'Schedule expression', disabled },
            ]}
          />
          {draft.mode === 'builder' ? (
            <ScheduleBuilderFields
              builder={draft}
              errors={errors}
              disabled={disabled}
              onChange={update}
            />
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
            <div className="rotation-window-input">
              <Input
                value={draft.windowHours}
                placeholder="4h"
                disabled={disabled}
                onChange={({ detail }) => update({ windowHours: detail.value })}
              />
            </div>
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
      </Container>
      <Container
        header={
          <Header variant="h2" info={infoLink('Rotation function')}>
            Rotation function
          </Header>
        }
      >
        <SpaceBetween size="l">
          <RotationFunctionField
            value={draft.lambdaArn}
            disabled={disabled}
            errorText={errors.lambdaArn}
            info={infoLink('Lambda rotation function')}
            onChange={(lambdaArn) => update({ lambdaArn })}
          />
          {strategy && (
            <RotationStrategyField
              {...strategy}
              draft={draft}
              info={infoLink('Rotation strategy')}
              disabled={disabled}
              errorText={errors.adminSecretArn}
              onChange={update}
            />
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}

interface RotationFunctionFieldProps {
  value: string;
  disabled: boolean;
  errorText?: string;
  info: ReactNode;
  onChange: (lambdaArn: string) => void;
}

function RotationFunctionField({
  value,
  disabled,
  errorText,
  info,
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
      info={info}
      description="Choose a Lambda function that can rotate this secret."
      constraintText="The function needs a resource-based policy that lets secretsmanager.amazonaws.com invoke it, and an execution role that can call Secrets Manager."
      errorText={errorText}
      secondaryControl={
        <Button
          iconName="refresh"
          variant="icon"
          ariaLabel="Refresh Lambda functions"
          disabled={disabled}
          loading={functions.isFetching}
          onClick={() => void functions.refetch()}
        />
      }
    >
      <SpaceBetween size="xxs">
        <Select
          selectedOption={selectedOption}
          options={options}
          placeholder="Lambda rotation function"
          ariaLabel="Lambda rotation function"
          filteringType="auto"
          filteringAriaLabel="Filter lambda functions"
          filteringPlaceholder="Search for a Lambda function..."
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
        <Link external externalIconAriaLabel="Opens in a new tab" href={lambdaPaths.createFunction}>
          Create function
        </Link>
      </SpaceBetween>
    </FormField>
  );
}
