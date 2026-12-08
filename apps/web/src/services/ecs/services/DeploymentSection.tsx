import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { DeploymentErrors, DeploymentValues } from './service-form-model';

interface DeploymentSectionProps {
  values: DeploymentValues;
  errors: DeploymentErrors | null;
  onChange: (changes: Partial<DeploymentValues>) => void;
}

/**
 * "Deployment configuration" with the rolling update settings, built without a capture. The
 * Daemon service type is left out: the emulator refuses it on Fargate.
 */
export function DeploymentSection({ values, errors, onChange }: DeploymentSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Deployment configuration" />}>
          Deployment configuration
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Desired tasks"
          description="Specify the number of tasks to launch."
          errorText={errors?.desiredCount ?? undefined}
        >
          <Input
            ariaLabel="Desired tasks"
            type="number"
            inputMode="numeric"
            value={values.desiredCount}
            invalid={Boolean(errors?.desiredCount)}
            onChange={({ detail }) => onChange({ desiredCount: detail.value })}
          />
        </FormField>
        <ExpandableSection headerText="Deployment options">
          <SpaceBetween size="l">
            <FormField
              label="Min running tasks %"
              description="The lower limit of running tasks during a deployment, as a percentage of the desired tasks."
              errorText={errors?.minimumHealthyPercent ?? undefined}
            >
              <Input
                ariaLabel="Min running tasks %"
                type="number"
                inputMode="numeric"
                value={values.minimumHealthyPercent}
                invalid={Boolean(errors?.minimumHealthyPercent)}
                onChange={({ detail }) => onChange({ minimumHealthyPercent: detail.value })}
              />
            </FormField>
            <FormField
              label="Max running tasks %"
              description="The upper limit of running and pending tasks during a deployment, as a percentage of the desired tasks."
              errorText={errors?.maximumPercent ?? undefined}
            >
              <Input
                ariaLabel="Max running tasks %"
                type="number"
                inputMode="numeric"
                value={values.maximumPercent}
                invalid={Boolean(errors?.maximumPercent)}
                onChange={({ detail }) => onChange({ maximumPercent: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
        <ExpandableSection headerText="Deployment failure detection">
          <SpaceBetween size="s">
            <Checkbox
              checked={values.circuitBreaker}
              description="Stops a deployment whose tasks keep failing to reach a steady state."
              onChange={({ detail }) =>
                onChange({
                  circuitBreaker: detail.checked,
                  rollback: detail.checked && values.rollback,
                })
              }
            >
              Use the Amazon ECS deployment circuit breaker
            </Checkbox>
            <Checkbox
              checked={values.rollback}
              disabled={!values.circuitBreaker}
              description="Rolls back to the last completed deployment when a deployment fails."
              onChange={({ detail }) => onChange({ rollback: detail.checked })}
            >
              Rollback on failures
            </Checkbox>
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}
