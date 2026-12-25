import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound, type ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { RETENTION_OPTIONS, retentionToOptionValue } from '../logs/logs-format';
import {
  RESOURCE_TYPE_LABELS,
  SOURCE_TYPE_LABELS,
  TELEMETRY_TYPES,
  VPC_AGGREGATION_OPTIONS,
  VPC_TRAFFIC_TYPE_OPTIONS,
} from './telemetry-labels';
import {
  hasCloudTrailSettings,
  hasDestination,
  hasLoadBalancerSettings,
  hasMskSettings,
  hasVpcFlowLogSettings,
  hasWafSettings,
} from './rule-delivery-form';
import {
  CloudTrailEventsContainer,
  KmsKeyArnField,
  LoadBalancerLoggingContainer,
  LogTypesField,
  MskMonitoringContainer,
  VpcFlowLogFormatFields,
} from './RuleDeliveryFields';
import { INGESTION_TABS, telemetryPaths } from './telemetry-paths';
import {
  telemetryQueryKeys,
  useCreateTelemetryRule,
  useTelemetryRule,
  useTelemetryRules,
  useUpdateTelemetryRule,
} from './telemetry-queries';
import {
  availableSourceTypes,
  buildRuleEdit,
  describeTelemetryRule,
  EMPTY_RULE_VALUES,
  reapplyRuleEdits,
  toRuleFormValues,
  toRuleSettings,
  validateRuleForm,
  type TelemetryRuleFormErrors,
  type TelemetryRuleFormValues,
} from './telemetry-rule-form';
import type { TelemetryRuleDetail } from './telemetry-types';
import { WafLoggingContainer } from './WafLoggingFields';

const HTTP_CONFLICT = 409;
const RULES_TAB_PATH = telemetryPaths.ingestionTab(INGESTION_TABS.enablementRules);

const RESOURCE_TYPE_OPTIONS: SelectProps.Option[] = Object.entries(RESOURCE_TYPE_LABELS).map(
  ([value, label]) => ({ value, label, description: value }),
);
const TELEMETRY_TYPE_OPTIONS: SelectProps.Option[] = TELEMETRY_TYPES.map((type) => ({
  value: type,
  label: type,
}));
const RETENTION_SELECT_OPTIONS: SelectProps.Option[] = RETENTION_OPTIONS.map((option) => ({
  value: retentionToOptionValue(option.days),
  label: option.label,
}));

function selected(
  options: readonly SelectProps.Option[],
  value: string,
): SelectProps.Option | null {
  return options.find((option) => option.value === value) ?? null;
}

interface RuleFieldsProps {
  values: TelemetryRuleFormValues;
  errors: TelemetryRuleFormErrors;
  onChange: (changes: Partial<TelemetryRuleFormValues>) => void;
  isCreate: boolean;
}

function RuleFields({ values, errors, onChange, isCreate }: RuleFieldsProps) {
  const sourceOptions = availableSourceTypes(values).map((type) => ({
    value: type,
    label: SOURCE_TYPE_LABELS[type] ?? type,
  }));
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Rule details</Header>}>
        <SpaceBetween size="l">
          {isCreate && (
            <FormField
              label="Rule name"
              constraintText="Up to 100 letters, numbers and the characters - _ . # /"
              errorText={errors.name}
            >
              <Input
                value={values.name}
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <FormField label="Resource type" errorText={errors.resourceType}>
            <Select
              selectedOption={selected(RESOURCE_TYPE_OPTIONS, values.resourceType)}
              options={RESOURCE_TYPE_OPTIONS}
              filteringType="auto"
              placeholder="Choose a resource type"
              onChange={({ detail }) =>
                onChange({ resourceType: detail.selectedOption.value ?? '', sourceTypes: [] })
              }
            />
          </FormField>
          <FormField label="Telemetry type" errorText={errors.telemetryType}>
            <Select
              selectedOption={selected(TELEMETRY_TYPE_OPTIONS, values.telemetryType)}
              options={TELEMETRY_TYPE_OPTIONS}
              placeholder="Choose a telemetry type"
              onChange={({ detail }) =>
                onChange({ telemetryType: detail.selectedOption.value ?? '' })
              }
            />
          </FormField>
          {sourceOptions.length > 0 && (
            <FormField
              label="Log sources - optional"
              description="Without a choice, the rule turns on every log source of the resource."
            >
              <Multiselect
                selectedOptions={sourceOptions.filter((option) =>
                  values.sourceTypes.includes(option.value),
                )}
                options={sourceOptions}
                placeholder="Choose log sources"
                onChange={({ detail }) =>
                  onChange({
                    sourceTypes: detail.selectedOptions.flatMap((option) =>
                      option.value ? [option.value] : [],
                    ),
                  })
                }
              />
            </FormField>
          )}
          <LogTypesField values={values} onChange={onChange} />
          <FormField
            label="Selection criteria - optional"
            description="Turns telemetry on only for the resources that match, for example by tag. Leave it empty for every resource of the type."
            errorText={errors.selectionCriteria}
          >
            <Input
              value={values.selectionCriteria}
              placeholder="ResourceTags.env = 'prod'"
              onChange={({ detail }) => onChange({ selectionCriteria: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      {hasDestination(values) && (
        <Container header={<Header variant="h2">Destination</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Log group name - optional"
              description="The log group each resource sends its logs to. <resourceId> stands for the resource's ID."
              errorText={errors.logGroupPattern}
            >
              <Input
                value={values.logGroupPattern}
                placeholder="/aws/vpc-flow-logs/<resourceId>"
                onChange={({ detail }) => onChange({ logGroupPattern: detail.value })}
              />
            </FormField>
            <FormField label="Retention">
              <Select
                selectedOption={selected(RETENTION_SELECT_OPTIONS, values.retention)}
                options={RETENTION_SELECT_OPTIONS}
                onChange={({ detail }) =>
                  onChange({ retention: detail.selectedOption.value ?? '' })
                }
              />
            </FormField>
            <KmsKeyArnField values={values} errors={errors} onChange={onChange} />
            {hasVpcFlowLogSettings(values) && (
              // Not a fragment: SpaceBetween would give its fields no gaps between them
              <SpaceBetween size="l">
                <FormField label="Traffic type">
                  <Select
                    selectedOption={selected(VPC_TRAFFIC_TYPE_OPTIONS, values.trafficType)}
                    options={VPC_TRAFFIC_TYPE_OPTIONS}
                    onChange={({ detail }) =>
                      onChange({ trafficType: detail.selectedOption.value ?? '' })
                    }
                  />
                </FormField>
                <FormField label="Maximum aggregation interval">
                  <Select
                    selectedOption={selected(VPC_AGGREGATION_OPTIONS, values.aggregationInterval)}
                    options={VPC_AGGREGATION_OPTIONS}
                    onChange={({ detail }) =>
                      onChange({ aggregationInterval: detail.selectedOption.value ?? '' })
                    }
                  />
                </FormField>
                <VpcFlowLogFormatFields values={values} errors={errors} onChange={onChange} />
              </SpaceBetween>
            )}
          </SpaceBetween>
        </Container>
      )}
      {hasCloudTrailSettings(values) && (
        <CloudTrailEventsContainer values={values} errors={errors} onChange={onChange} />
      )}
      {hasLoadBalancerSettings(values) && (
        <LoadBalancerLoggingContainer values={values} errors={errors} onChange={onChange} />
      )}
      {hasWafSettings(values) && (
        <WafLoggingContainer values={values} errors={errors} onChange={onChange} />
      )}
      {hasMskSettings(values) && <MskMonitoringContainer values={values} onChange={onChange} />}
    </SpaceBetween>
  );
}

interface RuleFormProps {
  /** The rule to edit; without one the form creates a rule. */
  rule?: TelemetryRuleDetail;
}

function RuleForm({ rule }: RuleFormProps) {
  const isCreate = rule === undefined;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const rules = useTelemetryRules();
  const createRule = useCreateTelemetryRule();
  const updateRule = useUpdateTelemetryRule(rule?.name ?? '');
  const { state, values, opened, change, hasChanged, replaced, reloadAfter } = useEditForm(
    telemetryQueryKeys.rule(rule?.name ?? ''),
    rule,
    (current) => (current ? toRuleFormValues(current.name, current.settings) : EMPTY_RULE_VALUES),
    { reapply: reapplyRuleEdits, describe: describeTelemetryRule },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refusedNames, setRefusedNames] = useState<string[]>([]);
  const validationOptions = {
    opened: isCreate ? undefined : opened,
    takenNames: [...(rules.data ?? []).map((rule) => rule.name), ...refusedNames],
  };
  const errors = hasSubmitted ? validateRuleForm(values, validationOptions) : {};
  const title = isCreate ? 'Create enablement rule' : `Edit ${rule.name}`;

  function done(message: string): void {
    notify({ type: 'success', content: message });
    navigate(RULES_TAB_PATH);
  }

  function failed(error: ApiError): void {
    if (isCreate && error.status === HTTP_CONFLICT) {
      setRefusedNames((current) => [...current, values.name]);
      return;
    }
    if (reloadAfter(error)) return;
    const verb = isCreate ? 'create' : 'update';
    reportError(error, `Failed to ${verb} enablement rule ${values.name}`);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateRuleForm(values, validationOptions)).length > 0) return;
    if (!state) {
      createRule.mutate(
        { ...toRuleSettings(values), name: values.name },
        { onSuccess: () => done(`Enablement rule ${values.name} was created.`), onError: failed },
      );
      return;
    }
    const edit = buildRuleEdit(values, opened, state.settings);
    if (isSameValue(edit.settings, edit.loaded)) {
      navigate(RULES_TAB_PATH);
      return;
    }
    updateRule.mutate(edit, {
      onSuccess: () => done(`Enablement rule ${values.name} was updated.`),
      onError: failed,
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Turn on telemetry for every resource of a type, including the ones created later."
          >
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isCreate ? 'Create rule' : 'Save changes'}
            isSubmitting={createRule.isPending || updateRule.isPending}
            onCancel={() => navigate(RULES_TAB_PATH)}
          />
        }
      >
        <SpaceBetween size="l">
          <RuleFields values={values} errors={errors} isCreate={isCreate} onChange={change} />
          {hasChanged && <ChangedFieldsAlert setting="The enablement rule" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Create enablement rule (built without a capture). */
export function CreateTelemetryRulePage() {
  return <RuleForm />;
}

/** Edit enablement rule (built without a capture): the name stays. */
export function EditTelemetryRulePage() {
  const name = useParams().rule ?? '';
  const rule = useTelemetryRule(name);
  const openedWith = freshData(rule);
  if (openedWith) return <RuleForm rule={openedWith} />;
  if (rule.error) {
    return isNotFound(rule.error) ? (
      <NotFoundState
        title="Enablement rule not found"
        message={`The enablement rule ${name} does not exist.`}
        backHref={RULES_TAB_PATH}
        backText="View enablement rules"
      />
    ) : (
      <ResourceErrorAlert
        error={rule.error}
        resourceLabel="enablement rule"
        onRetry={() => void rule.refetch()}
      />
    );
  }
  return <LoadingState text="Loading enablement rule" />;
}
