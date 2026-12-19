import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useSaveCanary } from './rest-stages-queries';
import {
  buildCanaryInput,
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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useSaveCanary(apiId, stage.name);
  const existing = stage.canary;
  const [values, setValues] = useState<CanaryFormValues>(() => ({
    percentTraffic: existing ? String(existing.percentTraffic) : DEFAULT_PERCENT,
    overrides: toVariableRows(existing?.stageVariableOverrides ?? {}),
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const overrideErrors = validateVariableRows(values.overrides);
  const percentProblem = percentError(values.percentTraffic);
  const backHref = apigatewayPaths.restStage(apiId, stage.name, STAGE_TABS.canary);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (percentProblem || hasRowErrors(overrideErrors)) return;
    save.mutate(buildCanaryInput(values, existing?.useStageCache ?? false), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: existing
            ? `Successfully updated the canary of stage ${stage.name}.`
            : `Successfully created a canary for stage ${stage.name}.`,
        });
        navigate(backHref);
      },
      onError: (error) => reportError(error, 'Failed to save the canary'),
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
            isSubmitting={save.isPending}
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
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: Create canary and Edit canary. */
export function CanaryFormPage() {
  return <StageLoader>{(loaded) => <CanaryForm {...loaded} />}</StageLoader>;
}
