import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { apigatewayPaths } from '../apigateway-paths';
import { useFormFlash } from '../use-form-flash';
import { restStageKey, useCreateCanary, useUpdateCanary } from './rest-stages-queries';
import {
  buildCanaryInput,
  canaryChanges,
  type CanaryFormValues,
  hasRowErrors,
  percentError,
  toVariableRows,
  validateVariableRows,
} from './stage-form-model';
import { STAGE_TABS } from './stage-tabs';
import { type LoadedStage, StageLoader } from './StageLoader';
import { VariableRowsEditor } from './VariableRowsEditor';

const DEFAULT_PERCENT = '10';

function CanaryForm({ apiId, stage }: LoadedStage) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-stages-canary-form');
  const create = useCreateCanary(apiId, stage.name);
  const update = useUpdateCanary(apiId, stage.name);
  const {
    state: { canary: existing },
    hasChanged,
    reloadAfter,
  } = useLoadedState(restStageKey(apiId, stage.name), stage);
  const [values, setValues] = useState<CanaryFormValues>(() => ({
    percentTraffic: stage.canary ? String(stage.canary.percentTraffic) : DEFAULT_PERCENT,
    overrides: toVariableRows(stage.canary?.stageVariableOverrides ?? {}),
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const overrideErrors = validateVariableRows(values.overrides);
  const percentProblem = percentError(values.percentTraffic);
  const backHref = apigatewayPaths.restStage(apiId, stage.name, STAGE_TABS.canary);

  function leave(success: string): void {
    flash.reportSuccess(success);
    navigate(backHref);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (percentProblem || hasRowErrors(overrideErrors)) return;
    const reportFailure = (error: ApiError) => {
      if (!reloadAfter(error)) flash.reportFailure(error, 'Failed to save the canary');
    };
    if (!existing) {
      create.mutate(buildCanaryInput(values), {
        onSuccess: () => leave(`Successfully created a canary for stage ${stage.name}.`),
        onError: reportFailure,
      });
      return;
    }
    const changes = canaryChanges(existing, values);
    if (!changes) {
      navigate(backHref);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => leave(`Successfully updated the canary of stage ${stage.name}.`),
      onError: reportFailure,
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={
              existing
                ? undefined
                : `The canary starts on the deployment stage ${stage.name} serves now. Use Deploy to canary to give it newer changes.`
            }
          >
            {existing ? 'Edit canary' : 'Create canary'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={existing ? 'Save changes' : 'Create canary'}
            isSubmitting={create.isPending || update.isPending}
            onCancel={() => navigate(backHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Canary settings</Header>}>
            <FormField
              label="Requests to the canary"
              description="The percentage of the stage's requests that the canary deployment answers."
              constraintText="From 0 to 100. Decimals are allowed."
              errorText={hasSubmitted ? percentProblem : undefined}
            >
              <Input
                type="number"
                inputMode="decimal"
                value={values.percentTraffic}
                ariaLabel="Requests to the canary"
                onChange={({ detail }) =>
                  setValues((current) => ({ ...current, percentTraffic: detail.value }))
                }
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Values the canary uses instead of the stage's own variables."
              >
                Stage variable overrides
              </Header>
            }
          >
            <VariableRowsEditor
              rows={values.overrides}
              errors={hasSubmitted ? overrideErrors : []}
              onChange={(overrides) => setValues((current) => ({ ...current, overrides }))}
              addLabel="Add override"
              empty="No overrides."
            />
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting={`The canary of stage ${stage.name}`}>
              {existing
                ? `The stage has a canary now, with ${existing.percentTraffic}% of the requests. Saving again changes it to the settings above.`
                : 'The stage has no canary now. Saving again creates one with the settings above.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: Create canary and Edit canary. */
export function CanaryFormPage() {
  return <StageLoader>{(loaded) => <CanaryForm {...loaded} />}</StageLoader>;
}
