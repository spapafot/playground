import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { UsagePlanApiSelect, UsagePlanStageSelect } from './ApiStageSelects';
import {
  type ApiStageDraft,
  buildCreateUsagePlanInput,
  createDefaultUsagePlanValues,
  hasUsagePlanErrors,
  type UsagePlanFormErrors,
  type UsagePlanFormValues,
  validateUsagePlan,
} from './usage-plan-form-model';
import { UsagePlanFields } from './UsagePlanFields';
import { useCreateUsagePlan } from './usage-plans-queries';

/** Built without a capture: the console's create wizard as one page, keys are added after. */
export function CreateUsagePlanPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useCreateUsagePlan();
  const [values, setValues] = useState<UsagePlanFormValues>(createDefaultUsagePlanValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateUsagePlan(values);
  const shownErrors: UsagePlanFormErrors = hasSubmitted ? errors : { apiStages: [], tags: [] };

  function change(changes: Partial<UsagePlanFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeStage(index: number, apiStage: ApiStageDraft): void {
    change({
      apiStages: values.apiStages.map((current, position) =>
        position === index ? apiStage : current,
      ),
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasUsagePlanErrors(errors)) return;
    const input = buildCreateUsagePlanInput(values);
    create.mutate(input, {
      onSuccess: (usagePlan) => {
        notify({ type: 'success', content: `Successfully created usage plan ${input.name}.` });
        navigate(apigatewayPaths.usagePlan(usagePlan.id));
      },
      onError: (error) => reportError(error, 'Failed to create the usage plan'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create usage plan</Header>}
        actions={
          <FormActions
            submitLabel="Create usage plan"
            isSubmitting={create.isPending}
            onCancel={() => navigate(apigatewayPaths.usagePlans)}
          />
        }
      >
        <SpaceBetween size="l">
          <UsagePlanFields values={values} errors={shownErrors} onChange={change} />
          <Container
            header={
              <Header
                variant="h2"
                description="The REST and WebSocket API stages the plan's keys can call. You can add more later."
              >
                API stages - <i>optional</i>
              </Header>
            }
          >
            <AttributeEditor<ApiStageDraft>
              items={values.apiStages}
              definition={[
                {
                  label: 'API',
                  control: (item, index) => (
                    <UsagePlanApiSelect
                      apiId={item.apiId}
                      onChange={(apiId) => changeStage(index, { apiId, stage: null })}
                    />
                  ),
                  errorText: (_item, index) => shownErrors.apiStages[index]?.apiId,
                },
                {
                  label: 'Stage',
                  control: (item, index) => (
                    <UsagePlanStageSelect
                      apiId={item.apiId}
                      stage={item.stage}
                      onChange={(stage) => changeStage(index, { apiId: item.apiId, stage })}
                    />
                  ),
                  errorText: (_item, index) => shownErrors.apiStages[index]?.stage,
                },
              ]}
              addButtonText="Add API stage"
              removeButtonText="Remove"
              empty="No API stages"
              onAddButtonClick={() =>
                change({ apiStages: [...values.apiStages, { apiId: null, stage: null }] })
              }
              onRemoveButtonClick={({ detail }) =>
                change({
                  apiStages: values.apiStages.filter((_stage, index) => index !== detail.itemIndex),
                })
              }
            />
          </Container>
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={values.tags}
              keyErrors={shownErrors.tags}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
