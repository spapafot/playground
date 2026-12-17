import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useEffect, useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../components/use-wizard-steps';
import { toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';
import { useEventBuses } from '../eventbridge-queries';
import { EventPatternStep } from './EventPatternStep';
import { ReviewStep } from './ReviewStep';
import { RuleDetailStep } from './RuleDetailStep';
import {
  isStepValid,
  type RuleWizardValues,
  STEP_INDEX,
  validatePattern,
  validateRuleDetail,
  validateSchedule,
  validateTarget,
} from './rule-wizard-model';
import type { RuleWizardMode } from './rule-wizard-types';
import { ScheduleStep } from './ScheduleStep';
import { TargetsStep } from './TargetsStep';

/** A name the API refused, shown on the Name field until the user changes it. */
export interface RejectedName {
  name: string;
  message: string;
}

interface RuleWizardProps {
  mode: RuleWizardMode;
  initialValues: RuleWizardValues;
  initialStepIndex?: number;
  /** Proposed in the execution role ARN of event bus targets. */
  accountId: string;
  isSubmitting: boolean;
  rejectedName?: RejectedName | null;
  /** Called with values that passed every step's validation. */
  onSubmit: (values: RuleWizardValues) => void;
  onCancel: () => void;
}

function buildStepTitles(mode: RuleWizardMode, values: RuleWizardValues): string[] {
  return [
    'Define rule detail',
    values.ruleKind === 'pattern' ? 'Build event pattern' : 'Define schedule',
    'Select target(s)',
    'Configure tags',
    mode === 'create' ? 'Review and create' : 'Review and update',
  ];
}

export function RuleWizard({
  mode,
  initialValues,
  initialStepIndex = STEP_INDEX.ruleDetail,
  accountId,
  isSubmitting,
  rejectedName = null,
  onSubmit,
  onCancel,
}: RuleWizardProps) {
  const eventBuses = useEventBuses();
  const [values, setValues] = useState(initialValues);
  const { activeStepIndex, setActiveStepIndex, showsErrors, navigate, submit } = useWizardSteps(
    (stepIndex) => isStepValid(stepIndex, values),
    STEP_INDEX.review,
    initialStepIndex,
  );

  useEffect(() => {
    if (rejectedName) setActiveStepIndex(STEP_INDEX.ruleDetail);
  }, [rejectedName, setActiveStepIndex]);

  function change(changes: Partial<RuleWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  const ruleDetailErrors = showsErrors(STEP_INDEX.ruleDetail) ? validateRuleDetail(values) : {};
  const nameRejected = rejectedName !== null && rejectedName.name === values.name.trim();
  const triggerErrors = showsErrors(STEP_INDEX.trigger);
  const targetErrors = showsErrors(STEP_INDEX.targets) ? values.targets.map(validateTarget) : [];
  const tagKeyErrors = showsErrors(STEP_INDEX.tags)
    ? toKeyErrors(validateEventBridgeTags(values.tags))
    : {};
  const eventBusList = eventBuses.data ?? [];
  const stepTitles = buildStepTitles(mode, values);

  const steps: WizardProps.Step[] = [
    {
      title: stepTitles[STEP_INDEX.ruleDetail] ?? '',
      content: (
        <RuleDetailStep
          mode={mode}
          values={values}
          errors={
            nameRejected ? { ...ruleDetailErrors, name: rejectedName.message } : ruleDetailErrors
          }
          eventBusNames={eventBusList.map((eventBus) => eventBus.name)}
          isLoadingEventBuses={eventBuses.isPending}
          onChange={change}
        />
      ),
    },
    {
      title: stepTitles[STEP_INDEX.trigger] ?? '',
      content:
        values.ruleKind === 'pattern' ? (
          <EventPatternStep
            values={values}
            errors={triggerErrors ? validatePattern(values) : {}}
            onChange={change}
          />
        ) : (
          <ScheduleStep
            values={values}
            errors={triggerErrors ? validateSchedule(values) : {}}
            onChange={change}
          />
        ),
    },
    {
      title: stepTitles[STEP_INDEX.targets] ?? '',
      content: (
        <TargetsStep
          targets={values.targets}
          errors={targetErrors}
          ruleEventBusName={values.eventBusName}
          accountId={accountId}
          eventBuses={eventBusList}
          isLoadingEventBuses={eventBuses.isPending}
          onChange={(targets) => change({ targets })}
        />
      ),
    },
    {
      title: stepTitles[STEP_INDEX.tags] ?? '',
      isOptional: true,
      content: (
        <Container
          header={
            <Header
              variant="h2"
              description="A tag is a label that you assign to a resource. Use tags to search and filter your resources."
            >
              Tags - <i>optional</i>
            </Header>
          }
        >
          <TagsEditor
            tags={values.tags}
            keyErrors={tagKeyErrors}
            empty="No tags associated with this resource."
            onChange={(tags) => change({ tags })}
          />
        </Container>
      ),
    },
    {
      title: stepTitles[STEP_INDEX.review] ?? '',
      content: <ReviewStep values={values} stepTitles={stepTitles} onEdit={setActiveStepIndex} />,
    },
  ];

  return (
    <Wizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={WIZARD_I18N_STRINGS}
      submitButtonText={mode === 'create' ? 'Create rule' : 'Update rule'}
      isLoadingNextStep={isSubmitting}
      onNavigate={({ detail }) => navigate(detail.requestedStepIndex)}
      onCancel={onCancel}
      onSubmit={() => submit(() => onSubmit(values))}
    />
  );
}
