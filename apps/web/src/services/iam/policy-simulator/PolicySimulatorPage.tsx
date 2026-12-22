import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useReportError } from '../../../shell/notifications';
import { PolicyEditor } from '../components/PolicyEditor';
import { ContextEntriesEditor } from './ContextEntriesEditor';
import { IdentitySelect } from './IdentitySelect';
import {
  policySimulatorApi,
  type SimulationInput,
  type SimulationResult,
  type SimulationSource,
} from './policy-simulator-api';
import {
  addContextKeys,
  buildSimulationInput,
  hasErrors,
  initialSimulatorValues,
  type SimulatorErrors,
  type SimulatorValues,
  toSimulationSource,
  validateSimulator,
  validateSource,
} from './policy-simulator-model';
import { SimulationResultsTable } from './SimulationResultsTable';

/** The identity to simulate, set by the Simulate buttons of users, user groups and roles. */
export const IDENTITY_SEARCH_PARAM = 'identity';
const ACTIONS_ROWS = 4;

export function PolicySimulatorPage() {
  const [searchParams] = useSearchParams();
  const reportError = useReportError();
  const [values, setValues] = useState<SimulatorValues>(() =>
    initialSimulatorValues(searchParams.get(IDENTITY_SEARCH_PARAM)),
  );
  const [errors, setErrors] = useState<SimulatorErrors>({});
  const simulation = useMutation<SimulationResult[], ApiError, SimulationInput>({
    mutationFn: policySimulatorApi.simulate,
  });
  const contextKeys = useMutation<string[], ApiError, SimulationSource>({
    mutationFn: policySimulatorApi.getContextKeys,
  });

  function change(change: Partial<SimulatorValues>) {
    setValues((current) => ({ ...current, ...change }));
  }

  function findContextKeys() {
    const sourceErrors = validateSource(values);
    setErrors(sourceErrors);
    if (hasErrors(sourceErrors)) return;
    contextKeys.mutate(toSimulationSource(values), {
      onSuccess: (keys) =>
        setValues((current) => ({
          ...current,
          contextEntries: addContextKeys(current.contextEntries, keys),
        })),
      onError: (error) => reportError(error, 'Failed to find the context keys'),
    });
  }

  function runSimulation(event: FormEvent) {
    event.preventDefault();
    const formErrors = validateSimulator(values);
    setErrors(formErrors);
    if (hasErrors(formErrors)) return;
    simulation.mutate(buildSimulationInput(values), {
      onError: (error) => reportError(error, 'Failed to run the simulation'),
    });
  }

  function clear() {
    setValues(initialSimulatorValues(null));
    setErrors({});
    simulation.reset();
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="The simulator evaluates the policies that you choose and determines the effective permissions for each of the actions that you specify."
        >
          Policy simulator
        </Header>
      }
    >
      <SpaceBetween size="l">
        <form onSubmit={runSimulation}>
          <Form
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button formAction="none" onClick={clear}>
                  Clear
                </Button>
                <Button variant="primary" loading={simulation.isPending}>
                  Run simulation
                </Button>
              </SpaceBetween>
            }
          >
            <SpaceBetween size="l">
              <Container header={<Header variant="h2">Policies</Header>}>
                <SpaceBetween size="l">
                  <FormField label="Policy source">
                    <RadioGroup
                      value={values.sourceType}
                      onChange={({ detail }) =>
                        change({ sourceType: detail.value as SimulatorValues['sourceType'] })
                      }
                      items={[
                        {
                          value: 'principal',
                          label: 'Existing user, user group, or role',
                          description: 'Simulate the policies that apply to an identity.',
                        },
                        {
                          value: 'custom',
                          label: 'Custom policy',
                          description:
                            'Simulate a policy document that is not attached to anything.',
                        },
                      ]}
                    />
                  </FormField>
                  {values.sourceType === 'principal' ? (
                    <IdentitySelect
                      arn={values.identityArn}
                      onChange={(identityArn) => change({ identityArn })}
                      errorText={errors.identityArn}
                    />
                  ) : (
                    <SpaceBetween size="l">
                      <FormField
                        label="Identity-based policy"
                        description="The policy that grants the permissions."
                        stretch
                      >
                        <PolicyEditor
                          value={values.policyDocument}
                          onChange={(policyDocument) => change({ policyDocument })}
                          ariaLabel="Identity-based policy"
                          errorText={errors.policyDocument}
                        />
                      </FormField>
                      <FormField
                        label={
                          <span>
                            Permissions boundary - <i>optional</i>
                          </span>
                        }
                        description="A policy that limits the permissions the identity-based policy can grant."
                        stretch
                      >
                        <PolicyEditor
                          value={values.permissionsBoundary}
                          onChange={(permissionsBoundary) => change({ permissionsBoundary })}
                          ariaLabel="Permissions boundary"
                          errorText={
                            values.permissionsBoundary.trim() ? errors.permissionsBoundary : ''
                          }
                        />
                      </FormField>
                    </SpaceBetween>
                  )}
                </SpaceBetween>
              </Container>
              <Container header={<Header variant="h2">Actions and resources</Header>}>
                <SpaceBetween size="l">
                  <FormField
                    label="Actions"
                    description="One action per line, in the form service:action."
                    errorText={errors.actions}
                  >
                    <Textarea
                      value={values.actions}
                      onChange={({ detail }) => change({ actions: detail.value })}
                      placeholder={'s3:GetObject\nsqs:SendMessage'}
                      rows={ACTIONS_ROWS}
                      invalid={Boolean(errors.actions)}
                    />
                  </FormField>
                  <FormField
                    label={
                      <span>
                        Resources - <i>optional</i>
                      </span>
                    }
                    description="One ARN per line. Without resources, each action is simulated for all resources (*)."
                  >
                    <Textarea
                      value={values.resources}
                      onChange={({ detail }) => change({ resources: detail.value })}
                      placeholder="arn:aws:s3:::amzn-s3-demo-bucket/*"
                      rows={ACTIONS_ROWS}
                    />
                  </FormField>
                </SpaceBetween>
              </Container>
              <Container
                header={
                  <Header
                    variant="h2"
                    description="Values for the condition keys the policies use, such as aws:SourceIp. A condition whose key has no value does not match."
                    actions={
                      <Button
                        formAction="none"
                        loading={contextKeys.isPending}
                        onClick={findContextKeys}
                      >
                        Find context keys
                      </Button>
                    }
                  >
                    Context keys - <i>optional</i>
                  </Header>
                }
              >
                <ContextEntriesEditor
                  entries={values.contextEntries}
                  onChange={(contextEntries) => change({ contextEntries })}
                  errors={errors.contextEntries}
                />
              </Container>
            </SpaceBetween>
          </Form>
        </form>
        <SimulationResultsTable results={simulation.data ?? null} loading={simulation.isPending} />
      </SpaceBetween>
    </ContentLayout>
  );
}
