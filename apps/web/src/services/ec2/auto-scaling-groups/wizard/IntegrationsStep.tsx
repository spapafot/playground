import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import { HealthCheckFields, TargetGroupsField } from '../GroupFields';
import {
  changeTargetGroups,
  type AsgWizardValues,
  type IntegrationsErrors,
  type LoadBalancingChoice,
} from './asg-wizard-model';

interface IntegrationsStepProps {
  values: AsgWizardValues;
  errors: IntegrationsErrors;
  onChange: (changes: Partial<AsgWizardValues>) => void;
}

/** Step 3: target groups of existing load balancers and the health checks. */
export function IntegrationsStep({ values, errors, onChange }: IntegrationsStepProps) {
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Load balancing" />}
            description="Use the options below to attach your Auto Scaling group to an existing load balancer."
          >
            Load balancing
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Tiles
            ariaLabel="Load balancing"
            value={values.loadBalancing}
            onChange={({ detail }) =>
              onChange({ loadBalancing: detail.value as LoadBalancingChoice })
            }
            items={[
              {
                value: 'none',
                label: 'No load balancer',
                description:
                  'Traffic to your Auto Scaling group will not be fronted by a load balancer.',
              },
              {
                value: 'existing',
                label: 'Attach to an existing load balancer',
                description: 'Choose from your existing load balancers.',
              },
            ]}
          />
          {values.loadBalancing === 'existing' && (
            <SpaceBetween size="m">
              <Header
                variant="h3"
                description="Select the load balancers that you want to attach to your Auto Scaling group."
              >
                Attach to an existing load balancer
              </Header>
              <TargetGroupsField
                vpcId={values.vpcId}
                targetGroupArns={values.targetGroupArns}
                errorText={errors.targetGroupArns}
                onChange={(targetGroupArns) =>
                  onChange(changeTargetGroups(values, targetGroupArns))
                }
              />
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Health checks" />}
            description="Health checks increase availability by replacing unhealthy instances. When you use multiple health checks, all are evaluated, and if at least one fails, instance replacement occurs."
          >
            Health checks
          </Header>
        }
      >
        <HealthCheckFields
          elbHealthCheck={values.elbHealthCheck}
          gracePeriod={values.healthCheckGracePeriod}
          gracePeriodError={errors.healthCheckGracePeriod}
          onChange={onChange}
        />
      </Container>
    </SpaceBetween>
  );
}
