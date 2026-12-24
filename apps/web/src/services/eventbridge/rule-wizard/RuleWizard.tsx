import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { useEffect, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useReportError } from '../../../shell/notifications';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../components/use-wizard-steps';
import { toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';
import { useEventBuses } from '../eventbridge-queries';
import { useApiDestinations } from '../integration/integration-queries';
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
} from './rule-wizard-model';
import { resolveTargetRoles } from './resolve-target-roles';
import { type ApiDestinationEndpoints, validateTarget } from './rule-target-model';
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
  /** The tags of the rule to edit, to show those of AWS next to the editable ones. */
  storedTags?: Readonly<Record<string, string>>;
  isSubmitting: boolean;
  rejectedName?: RejectedName | null;
  /** Called with values that passed every step's validation, once their roles exist. */
  onSubmit: (values: RuleWizardValues) => void;
  onCancel: () => void;
}

const NO_TAGS = {};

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
  storedTags = NO_TAGS,
  isSubmitting,
  rejectedName = null,
  onSubmit,
  onCancel,
}: RuleWizardProps) {
  const eventBuses = useEventBuses();
  const reportError = useReportError();
  const [values, setValues] = useState(initialValues);
  const [isCreatingRoles, setIsCreatingRoles] = useState(false);
  const apiDestinations = useApiDestinations(
    values.targets.some(({ kind }) => kind === 'api-destination'),
  );
  const endpoints: ApiDestinationEndpoints = new Map(
    (apiDestinations.data ?? []).map(({ arn, endpoint }) => [arn, endpoint]),
  );
  const { activeStepIndex, setActiveStepIndex, showsErrors, navigate, submit } = useWizardSteps(
    (stepIndex) => isStepValid(stepIndex, values, endpoints),
    STEP_INDEX.review,
    initialStepIndex,
  );

  useEffect(() => {
    if (rejectedName) setActiveStepIndex(STEP_INDEX.ruleDetail);
  }, [rejectedName, setActiveStepIndex]);

  function change(changes: Partial<RuleWizardValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function createRolesAndSubmit(): Promise<void> {
    setIsCreatingRoles(true);
    try {
      const targets = await resolveTargetRoles(values.targets, (created) =>
        change({ targets: created }),
      );
      onSubmit({ ...values, targets });
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the execution role');
    } finally {
      setIsCreatingRoles(false);
    }
  }

  const ruleDetailErrors = showsErrors(STEP_INDEX.ruleDetail) ? validateRuleDetail(values) : {};
  const nameRejected = rejectedName !== null && rejectedName.name === values.name.trim();
  const triggerErrors = showsErrors(STEP_INDEX.trigger);
  const targetErrors = showsErrors(STEP_INDEX.targets)
    ? values.targets.map((target) => validateTarget(target, values.eventBusName, endpoints))
    : [];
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
          <SpaceBetween size="l">
            <ReservedTags tags={storedTags} />
            <TagsEditor
              tags={values.tags}
              keyErrors={tagKeyErrors}
              empty="No tags associated with this resource."
              onChange={(tags) => change({ tags })}
            />
          </SpaceBetween>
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
      isLoadingNextStep={isSubmitting || isCreatingRoles}
      onNavigate={({ detail }) => navigate(detail.requestedStepIndex)}
      onCancel={onCancel}
      onSubmit={() => submit(() => void createRolesAndSubmit())}
    />
  );
}
