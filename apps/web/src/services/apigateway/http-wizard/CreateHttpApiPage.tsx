import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateHttpApi } from '../apigateway-queries';
import { useFormFlash } from '../../../shell/use-form-flash';
import { ConfigureApiStep } from './ConfigureApiStep';
import {
  createInitialValues,
  type HttpApiWizardValues,
  isStepValid,
  proposeRoutes,
  STEP_INDEX,
  STEP_TITLES,
  toCreateInput,
  validateConfigure,
  validateRoutes,
  validateStages,
} from './http-wizard-model';
import { ReviewStep } from './ReviewStep';
import { RoutesStep } from './RoutesStep';
import { StagesStep } from './StagesStep';

const LAST_STEP_INDEX = STEP_INDEX.review;

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  // The console's skip button reads "Review and create", the title of the target step
  skipToButtonLabel: (targetStep) => targetStep.title,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

const NO_ERRORS = { name: undefined, integrations: [] };

export function CreateHttpApiPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-wizard-create-http-api-page');
  const createHttpApi = useCreateHttpApi();
  const [values, setValues] = useState<HttpApiWizardValues>(createInitialValues);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP_INDEX.configure);
  // A step shows its errors once the user has tried to leave it
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());

  function change(changes: Partial<HttpApiWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function markValidated(stepIndexes: number[]): void {
    setValidatedSteps((current) => new Set([...current, ...stepIndexes]));
  }

  function findInvalidStep(targetStepIndex: number): number | undefined {
    for (let stepIndex = STEP_INDEX.configure; stepIndex < targetStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex, values)) return stepIndex;
    }
    return undefined;
  }

  /** Leaving step 1 for the first time proposes a route per integration, as the console does. */
  function proposeRoutesOnce(): void {
    if (values.routesProposed) return;
    change({ routes: proposeRoutes(values.integrations), routesProposed: true });
  }

  function goToStep({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    const stepsToCheck = Array.from(
      { length: requestedStepIndex - activeStepIndex },
      (_unused, offset) => activeStepIndex + offset,
    );
    markValidated(stepsToCheck);
    const invalidStep = findInvalidStep(requestedStepIndex);
    if (invalidStep === undefined || invalidStep > STEP_INDEX.configure) proposeRoutesOnce();
    setActiveStepIndex(invalidStep ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = findInvalidStep(LAST_STEP_INDEX);
    if (invalidStep !== undefined) {
      markValidated([invalidStep]);
      setActiveStepIndex(invalidStep);
      return;
    }
    const input = toCreateInput(values);
    createHttpApi.mutate(input, {
      onSuccess: (api) => {
        flash.reportSuccess(`Successfully created API ${api.name} (${api.id}).`);
        navigate(apigatewayPaths.httpApi(api.id));
      },
      onError: (error) => flash.reportFailure(error, `Failed to create API ${input.name}`),
    });
  }

  const showsErrors = (stepIndex: number) => validatedSteps.has(stepIndex);

  const steps: WizardProps.Step[] = [
    {
      title: STEP_TITLES[STEP_INDEX.configure] ?? '',
      content: (
        <ConfigureApiStep
          values={values}
          errors={showsErrors(STEP_INDEX.configure) ? validateConfigure(values) : NO_ERRORS}
          onChange={change}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.routes] ?? '',
      isOptional: true,
      content: (
        <RoutesStep
          values={values}
          errors={showsErrors(STEP_INDEX.routes) ? validateRoutes(values) : []}
          onChange={(routes) => change({ routes })}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.stages] ?? '',
      isOptional: true,
      content: (
        <StagesStep
          values={values}
          errors={showsErrors(STEP_INDEX.stages) ? validateStages(values) : []}
          onChange={(stages) => change({ stages })}
        />
      ),
    },
    {
      title: STEP_TITLES[STEP_INDEX.review] ?? '',
      content: <ReviewStep values={values} onEdit={setActiveStepIndex} />,
    },
  ];

  return (
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      allowSkipTo
      i18nStrings={I18N_STRINGS}
      submitButtonText="Create"
      isLoadingNextStep={createHttpApi.isPending}
      onNavigate={({ detail }) => goToStep(detail)}
      onCancel={() => navigate(apigatewayPaths.apis)}
      onSubmit={submit}
    />
  );
}
