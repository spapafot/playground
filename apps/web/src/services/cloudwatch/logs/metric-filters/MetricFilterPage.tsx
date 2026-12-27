import SpaceBetween from '@cloudscape-design/components/space-between';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormWizard } from '../../../../components/FormWizard';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { cloudwatchPaths, FILTER_PATTERN_SEARCH_PARAM } from '../../cloudwatch-paths';
import {
  logSettingsQueryKeys,
  useMetricFilter,
  useSaveMetricFilter,
} from '../log-group/settings/log-settings-queries';
import type { MetricFilter } from '../log-group/settings/log-settings-types';
import { useLogGroup } from '../logs-queries';
import { AssignMetricStep } from './AssignMetricStep';
import { DefinePatternStep } from './DefinePatternStep';
import {
  describeMetricFilter,
  draftFromFilter,
  emptyDraft,
  hasErrors,
  metricErrors,
  type MetricFilterDraft,
  type MetricFilterErrors,
  patternErrors,
  reapplyMetricFilterEdits,
  toMetricFilterInput,
} from './metric-filter-form';
import { ReviewStep } from './ReviewStep';

const METRIC_FILTERS_TAB = 'metric-filters';
const PATTERN_STEP = 0;
const METRIC_STEP = 1;
const HTTP_CONFLICT = 409;

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  skipToButtonLabel: (targetStep) => `Skip to ${targetStep.title}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

function stepErrors(draft: MetricFilterDraft, stepIndex: number): MetricFilterErrors {
  return stepIndex === PATTERN_STEP ? patternErrors(draft) : metricErrors(draft);
}

interface MetricFilterWizardProps {
  logGroupName: string;
  /** Fills the form when it creates a filter. */
  filterPattern: string;
  /** The filter to edit; its name cannot change. */
  filter?: MetricFilter;
}

function MetricFilterWizard({ logGroupName, filterPattern, filter }: MetricFilterWizardProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const form = useEditForm(
    logSettingsQueryKeys.metricFilter(logGroupName, filter?.name ?? ''),
    filter,
    (current) => (current ? draftFromFilter(current) : emptyDraft(filterPattern)),
    { reapply: reapplyMetricFilterEdits, describe: describeMetricFilter },
  );
  const { values: draft, change } = form;
  const opened = filter && toMetricFilterInput(form.opened);
  const save = useSaveMetricFilter(logGroupName, opened);
  const [activeStepIndex, setActiveStepIndex] = useState(PATTERN_STEP);
  const [errors, setErrors] = useState<MetricFilterErrors>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const backToGroup = cloudwatchPaths.logGroupTab(logGroupName, METRIC_FILTERS_TAB);

  /** The first step before the requested one whose fields are invalid, if any. */
  function firstInvalidStep(upTo: number): number | undefined {
    for (
      let stepIndex = PATTERN_STEP;
      stepIndex < upTo && stepIndex <= METRIC_STEP;
      stepIndex += 1
    ) {
      const found = stepErrors(draft, stepIndex);
      if (hasErrors(found)) {
        setErrors(found);
        return stepIndex;
      }
    }
    setErrors({});
    return undefined;
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex <= activeStepIndex) {
      setActiveStepIndex(requestedStepIndex);
      return;
    }
    setActiveStepIndex(firstInvalidStep(requestedStepIndex) ?? requestedStepIndex);
  }

  function submit(): void {
    const invalidStep = firstInvalidStep(METRIC_STEP + 1);
    if (invalidStep !== undefined) {
      setActiveStepIndex(invalidStep);
      return;
    }
    setSubmitError(undefined);
    const input = toMetricFilterInput(draft);
    if (opened && isSameValue(input, opened)) {
      navigate(backToGroup);
      return;
    }
    save.mutate(input, {
      onSuccess: (saved) => {
        const action = opened ? 'updated' : 'created';
        notify({ type: 'success', content: `Metric filter ${saved.name} was ${action}.` });
        navigate(backToGroup);
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT && !opened) {
          setErrors({ name: 'A metric filter with this name already exists. Enter another name.' });
          setActiveStepIndex(METRIC_STEP);
          return;
        }
        if (!form.reloadAfter(error)) setSubmitError(error.message);
      },
    });
  }

  return (
    <FormWizard
      i18nStrings={I18N_STRINGS}
      activeStepIndex={activeStepIndex}
      submitButtonText={opened ? 'Save changes' : 'Create metric filter'}
      isLoadingNextStep={save.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => navigate(backToGroup)}
      onSubmit={submit}
      steps={[
        {
          title: 'Define pattern',
          description: `Metric filters turn the log events of ${logGroupName} that match a pattern into metric data points.`,
          content: (
            <DefinePatternStep
              logGroupName={logGroupName}
              filterPattern={draft.filterPattern}
              errorText={errors.filterPattern}
              onChange={(filterPattern) => change({ filterPattern })}
            />
          ),
        },
        {
          title: 'Assign metric',
          content: (
            <AssignMetricStep
              draft={draft}
              errors={errors}
              isEditing={opened !== undefined}
              onChange={change}
            />
          ),
        },
        {
          title: opened ? 'Review and save' : 'Review and create',
          errorText: submitError,
          content: (
            <SpaceBetween size="l">
              <ReviewStep draft={draft} onEditStep={setActiveStepIndex} />
              {form.hasChanged && (
                <ChangedFieldsAlert setting="The metric filter" replaced={form.replaced} />
              )}
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}

/** Create metric filter, and Edit metric filter when the route names a filter. */
export function MetricFilterPage() {
  const { group: logGroupName = '', filter: filterName } = useParams();
  const [searchParams] = useSearchParams();
  const logGroup = useLogGroup(logGroupName);
  const existing = useMetricFilter(logGroupName, filterName);

  const openedWith = freshData(existing);
  if (openedWith) {
    return <MetricFilterWizard logGroupName={logGroupName} filterPattern="" filter={openedWith} />;
  }

  const notFound = isNotFound(logGroup.error) || isNotFound(existing.error);
  if (notFound) {
    return (
      <NotFoundState
        title={filterName ? 'Metric filter not found' : 'Log group not found'}
        message={
          filterName
            ? `The metric filter ${filterName} of ${logGroupName} does not exist.`
            : `The log group ${logGroupName} does not exist.`
        }
        backHref={
          filterName
            ? cloudwatchPaths.logGroupTab(logGroupName, METRIC_FILTERS_TAB)
            : cloudwatchPaths.logGroups
        }
        backText={filterName ? 'Go to the log group' : 'Go to Log management'}
      />
    );
  }
  const error = logGroup.error ?? existing.error;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="metric filter"
        onRetry={() => void Promise.all([logGroup.refetch(), existing.refetch()])}
      />
    );
  }
  if (logGroup.isPending || filterName !== undefined) {
    return <LoadingState text="Loading metric filter" />;
  }
  return (
    <MetricFilterWizard
      logGroupName={logGroupName}
      filterPattern={searchParams.get(FILTER_PATTERN_SEARCH_PARAM) ?? ''}
    />
  );
}
