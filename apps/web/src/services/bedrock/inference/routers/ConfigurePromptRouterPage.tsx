import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import Slider from '@cloudscape-design/components/slider';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useModelOptions } from '../../bedrock-queries';
import type { SystemInferenceProfile } from '../../bedrock-types';
import { inferencePaths } from '../inference-paths';
import { useCreatePromptRouter } from '../inference-queries';
import {
  hasRouterFormErrors,
  INITIAL_ROUTER_VALUES,
  MAX_QUALITY_DIFFERENCE,
  QUALITY_DIFFERENCE_STEP,
  ROUTER_NAME_CONSTRAINT,
  type RouterFormValues,
  secondModelCandidates,
  validateRouterForm,
  withFirstModel,
  withModels,
} from './router-form';

function toOption(profile: SystemInferenceProfile): SelectProps.Option {
  return { value: profile.arn, label: profile.name, description: profile.id };
}

function selectedOption(
  options: readonly SelectProps.Option[],
  value: string | null,
): SelectProps.Option | null {
  return options.find((option) => option.value === value) ?? null;
}

/** Built without a capture (the console's form was not opened); see the screen spec. */
export function ConfigurePromptRouterPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRouter = useCreatePromptRouter();
  const { data: options, isPending, error } = useModelOptions();
  const [values, setValues] = useState<RouterFormValues>(INITIAL_ROUTER_VALUES);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRouterForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  const firstOptions = (options?.inferenceProfiles ?? []).map(toOption);
  const secondOptions = secondModelCandidates(options, values.firstModelArn).map(toOption);
  const fallbackOptions = [values.firstModelArn, values.secondModelArn].flatMap((arn) => {
    const option = firstOptions.find((candidate) => candidate.value === arn);
    return option ? [option] : [];
  });
  const loadStatus = isPending ? 'loading' : error ? 'error' : 'finished';

  function change(changes: Partial<RouterFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const { firstModelArn, secondModelArn, fallbackModelArn } = values;
    if (hasRouterFormErrors(errors) || !firstModelArn || !secondModelArn || !fallbackModelArn) {
      return;
    }
    createRouter.mutate(
      {
        name: values.name,
        description: values.description || undefined,
        modelArns: [firstModelArn, secondModelArn],
        fallbackModelArn,
        responseQualityDifference: values.responseQualityDifference,
      },
      {
        onSuccess: (router) => {
          notify({ type: 'success', content: `Prompt router ${router.name} configured.` });
          navigate(inferencePaths.router(router.arn));
        },
        onError: (createError) => reportError(createError, 'Failed to configure prompt router'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Configure prompt router</Header>}
        actions={
          <FormActions
            submitLabel="Configure prompt router"
            isSubmitting={createRouter.isPending}
            onCancel={() => navigate(inferencePaths.routers('configured'))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Prompt router details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Router name"
                constraintText={ROUTER_NAME_CONSTRAINT}
                errorText={shownErrors?.name ?? undefined}
              >
                <Input
                  value={values.name}
                  placeholder="Enter a router name"
                  invalid={Boolean(shownErrors?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 200 characters."
                errorText={shownErrors?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  placeholder="Enter description"
                  invalid={Boolean(shownErrors?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Choose two models from the same model family. The router sends each request to the model that it predicts gives the best response at the lowest cost."
              >
                Routing configuration
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Model 1" errorText={shownErrors?.firstModel ?? undefined}>
                <Select
                  selectedOption={selectedOption(firstOptions, values.firstModelArn)}
                  options={firstOptions}
                  onChange={({ detail }) =>
                    setValues((current) =>
                      withFirstModel(current, detail.selectedOption.value ?? '', options),
                    )
                  }
                  placeholder="Choose a model"
                  filteringType="auto"
                  statusType={loadStatus}
                  loadingText="Loading models"
                  errorText="The models could not be loaded."
                  empty="No inference profiles"
                  invalid={Boolean(shownErrors?.firstModel)}
                />
              </FormField>
              <FormField
                label="Model 2"
                description="A model of the same family as model 1."
                errorText={shownErrors?.secondModel ?? undefined}
              >
                <Select
                  selectedOption={selectedOption(secondOptions, values.secondModelArn)}
                  options={secondOptions}
                  onChange={({ detail }) =>
                    setValues((current) =>
                      withModels(
                        current,
                        current.firstModelArn,
                        detail.selectedOption.value ?? null,
                      ),
                    )
                  }
                  placeholder="Choose a model"
                  disabled={!values.firstModelArn}
                  filteringType="auto"
                  empty="No other model of this family"
                  invalid={Boolean(shownErrors?.secondModel)}
                />
              </FormField>
              <FormField
                label="Fallback model"
                description="The model the router uses when neither model meets the routing criteria."
                errorText={shownErrors?.fallbackModel ?? undefined}
              >
                <Select
                  selectedOption={selectedOption(fallbackOptions, values.fallbackModelArn)}
                  options={fallbackOptions}
                  onChange={({ detail }) =>
                    change({ fallbackModelArn: detail.selectedOption.value ?? null })
                  }
                  placeholder="Choose the fallback model"
                  disabled={fallbackOptions.length === 0}
                  invalid={Boolean(shownErrors?.fallbackModel)}
                />
              </FormField>
              <FormField
                label="Response quality difference"
                description="The difference in response quality between the two models, as a percentage, that the router tolerates to use the cheaper model."
              >
                <SpaceBetween size="xs">
                  <Slider
                    value={values.responseQualityDifference}
                    min={0}
                    max={MAX_QUALITY_DIFFERENCE}
                    step={QUALITY_DIFFERENCE_STEP}
                    valueFormatter={(value) => `${value}%`}
                    ariaLabel="Response quality difference"
                    onChange={({ detail }) => change({ responseQualityDifference: detail.value })}
                  />
                  <Box variant="small">{values.responseQualityDifference}%</Box>
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
