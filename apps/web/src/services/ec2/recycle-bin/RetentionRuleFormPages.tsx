import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { LoadBalancerTagsSection } from '../load-balancers/LoadBalancerFormSections';
import {
  type CreateRetentionRuleInput,
  recycleBinApi,
  type RetentionRule,
  type RetentionRuleChanges,
} from './recycle-bin-api';
import {
  isRecycleBinResourceType,
  RESOURCE_TYPE_OPTIONS,
  RESOURCE_TYPES,
} from './recycle-bin-format';
import { useRetentionRule, useRetentionRuleMutation } from './recycle-bin-queries';
import {
  canBeLocked,
  EMPTY_RETENTION_RULE,
  hasErrors,
  MAX_EXCLUSION_TAGS,
  MAX_RESOURCE_TAGS,
  type RetentionRuleDraft,
  type RetentionRuleErrors,
  toCreateRetentionRuleInput,
  toRetentionRuleDraft,
  toRetentionRuleChanges,
  validateRetentionRule,
} from './retention-rule-form';
import { RetentionRuleNotFound } from './RetentionRuleDetailPage';
import { RuleLockFields } from './RuleLockFields';

const NO_ERRORS: RetentionRuleErrors = {
  resourceTagRows: [],
  excludeResourceTagRows: [],
  tagRows: [],
};

interface SectionProps {
  draft: RetentionRuleDraft;
  errors: RetentionRuleErrors;
  onChange: (changes: Partial<RetentionRuleDraft>) => void;
}

function OptionalLabel({ text }: { text: string }) {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}

function RuleDetailsSection({ draft, errors, onChange }: SectionProps) {
  return (
    <Container header={<Header variant="h2">Rule details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label={<OptionalLabel text="Retention rule name" />}
          controlId="retention-rule-name"
          description="The name is saved as a tag with the key Name."
          errorText={errors.name}
        >
          <Input
            controlId="retention-rule-name"
            value={draft.name}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <FormField
          label={<OptionalLabel text="Retention rule description" />}
          controlId="retention-rule-description"
          errorText={errors.description}
        >
          <Input
            controlId="retention-rule-description"
            value={draft.description}
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function RuleTagsField({
  label,
  description,
  tags,
  maxTags,
  rowErrors,
  errorText,
  onChange,
}: {
  label: ReactNode;
  description: string;
  tags: TagDraft[];
  maxTags: number;
  rowErrors: Array<string | null>;
  errorText?: string;
  onChange: (tags: TagDraft[]) => void;
}) {
  return (
    <FormField label={label} description={description} errorText={errorText} stretch>
      <TagsEditor
        tags={tags}
        maxTags={maxTags}
        keyErrors={rowErrors}
        empty="No tags added."
        onChange={onChange}
      />
    </FormField>
  );
}

function RuleSettingsSection({
  draft,
  errors,
  onChange,
  isEditing,
}: SectionProps & { isEditing: boolean }) {
  const { plural, maxRetentionDays, option } = RESOURCE_TYPES[draft.resourceType];
  return (
    <Container header={<Header variant="h2">Rule settings</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Resource type"
          description={
            isEditing
              ? 'The resource type of a rule cannot change.'
              : 'The type of resource that the rule keeps after it is deleted.'
          }
        >
          <Select
            ariaLabel="Resource type"
            disabled={isEditing}
            options={RESOURCE_TYPE_OPTIONS}
            selectedOption={{ value: draft.resourceType, label: option }}
            onChange={({ detail }) => {
              const { value } = detail.selectedOption;
              if (isRecycleBinResourceType(value)) onChange({ resourceType: value });
            }}
          />
        </FormField>
        <Checkbox
          checked={draft.appliesToAll}
          onChange={({ detail }) => onChange({ appliesToAll: detail.checked })}
          description="Leave this off to choose the resources by their tags."
        >
          Apply to all resources
        </Checkbox>
        {draft.appliesToAll && (
          <Alert type="info">
            Once the rule is available, all {plural} that are deleted stay in the Recycle Bin for
            the retention period, also those that other tools delete.
          </Alert>
        )}
        {draft.appliesToAll ? (
          <RuleTagsField
            label={<OptionalLabel text="Exclusion tags" />}
            description={`The rule leaves out ${plural} with one of these tags. A tag without a value matches only an empty value.`}
            tags={draft.excludeResourceTags}
            maxTags={MAX_EXCLUSION_TAGS}
            rowErrors={errors.excludeResourceTagRows}
            onChange={(excludeResourceTags) => onChange({ excludeResourceTags })}
          />
        ) : (
          <RuleTagsField
            label="Resource tags to match"
            description={`The rule keeps ${plural} with one of these tags. A tag without a value matches only an empty value.`}
            tags={draft.resourceTags}
            maxTags={MAX_RESOURCE_TAGS}
            rowErrors={errors.resourceTagRows}
            errorText={errors.resourceTags}
            onChange={(resourceTags) => onChange({ resourceTags })}
          />
        )}
        <FormField
          label="Retention period (days)"
          controlId="retention-days"
          description={`How long ${plural} stay in the Recycle Bin before they are deleted permanently.`}
          constraintText={`1-${maxRetentionDays} days`}
          errorText={errors.retentionDays}
        >
          <Input
            controlId="retention-days"
            type="number"
            inputMode="numeric"
            value={draft.retentionDays}
            onChange={({ detail }) => onChange({ retentionDays: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function RuleLockSection({ draft, errors, onChange }: SectionProps) {
  const isLockable = canBeLocked(draft);
  const isLocking = draft.isLocked && isLockable;
  return (
    <Container header={<Header variant="h2">Rule lock settings</Header>}>
      <SpaceBetween size="m">
        <RadioGroup
          ariaLabel="Rule lock settings"
          value={isLocking ? 'lock' : 'unlock'}
          onChange={({ detail }) => onChange({ isLocked: detail.value === 'lock' })}
          items={[
            {
              value: 'unlock',
              label: 'Unlock',
              description: 'The rule can be changed and deleted at any time.',
            },
            {
              value: 'lock',
              label: 'Lock',
              disabled: !isLockable,
              description: isLockable
                ? 'Nobody can change or delete the rule until it is unlocked and the unlock delay period has ended.'
                : 'Only a rule that applies to all resources, without exclusion tags, can be locked.',
            },
          ]}
        />
        {isLocking && (
          <RuleLockFields
            resourceType={draft.resourceType}
            unlockDelayDays={draft.unlockDelayDays}
            onUnlockDelayDaysChange={(unlockDelayDays) => onChange({ unlockDelayDays })}
            isAcknowledged={draft.isLockAcknowledged}
            onAcknowledgedChange={(isLockAcknowledged) => onChange({ isLockAcknowledged })}
            unlockDelayError={errors.unlockDelayDays}
            acknowledgementError={errors.lockAcknowledgement}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

interface RetentionRuleFormProps {
  /** The rule that is edited; left out on the create page. */
  rule?: RetentionRule;
  isSubmitting: boolean;
  /** loadedRule: what the draft started from, also when the rule was read again since then. */
  onSubmit: (draft: RetentionRuleDraft, loadedRule: RetentionRule | undefined) => void;
  onCancel: () => void;
}

function RetentionRuleForm({ rule, isSubmitting, onSubmit, onCancel }: RetentionRuleFormProps) {
  const isEditing = rule !== undefined;
  const title = isEditing ? 'Edit retention rule' : 'Create retention rule';
  const [loadedRule] = useState(rule);
  const [draft, setDraft] = useState(() =>
    loadedRule ? toRetentionRuleDraft(loadedRule) : EMPTY_RETENTION_RULE,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRetentionRule(draft);
  const section: SectionProps = {
    draft,
    errors: hasSubmitted ? errors : NO_ERRORS,
    onChange: (changes) => setDraft((current) => ({ ...current, ...changes })),
  };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasErrors(errors)) onSubmit(draft, loadedRule);
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic={title} />}
            description="A retention rule keeps deleted resources in the Recycle Bin, where you can recover them until the retention period ends."
          >
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isEditing ? 'Save retention rule' : 'Create retention rule'}
            isSubmitting={isSubmitting}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <RuleDetailsSection {...section} />
          <RuleSettingsSection {...section} isEditing={isEditing} />
          {!isEditing && <RuleLockSection {...section} />}
          {!isEditing && (
            <LoadBalancerTagsSection
              title="Tags"
              description="Tags can help you manage, identify, organize, search for and filter resources."
              empty="No tags associated with this resource."
              tags={draft.tags}
              onChange={(tags) => section.onChange({ tags })}
              showErrors={hasSubmitted}
            />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateRetentionRulePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useRetentionRuleMutation((input: CreateRetentionRuleInput) =>
    recycleBinApi.createRule(input),
  );
  return (
    <RetentionRuleForm
      isSubmitting={create.isPending}
      onCancel={() => navigate(ec2Paths.retentionRules)}
      onSubmit={(draft) =>
        create.mutate(toCreateRetentionRuleInput(draft), {
          onSuccess: (ruleId) => {
            notify({
              type: 'success',
              content: `Successfully created retention rule ${draft.name.trim() || ruleId}.`,
            });
            navigate(ec2Paths.retentionRule(ruleId));
          },
          onError: (error) => reportError(error, 'Failed to create the retention rule'),
        })
      }
    />
  );
}

export function EditRetentionRulePage() {
  const { ruleId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const rule = useRetentionRule(ruleId);
  const update = useRetentionRuleMutation((changes: RetentionRuleChanges) =>
    recycleBinApi.updateRule(ruleId, changes),
  );
  const backToRule = () => navigate(ec2Paths.retentionRule(ruleId));

  if (isNotFound(rule.error)) return <RetentionRuleNotFound ruleId={ruleId} />;
  if (rule.error && !rule.data) {
    return (
      <ResourceErrorAlert
        error={rule.error}
        resourceLabel="the retention rule"
        onRetry={() => void rule.refetch()}
      />
    );
  }
  const { data } = rule;
  if (!data) return <LoadingState text="Loading retention rule" />;

  return (
    <RetentionRuleForm
      rule={data}
      isSubmitting={update.isPending}
      onCancel={backToRule}
      onSubmit={(draft, loadedRule = data) =>
        update.mutate(toRetentionRuleChanges(draft, loadedRule), {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully updated retention rule ${draft.name.trim() || ruleId}.`,
            });
            backToRule();
          },
          onError: (error: ApiError) => reportError(error, 'Failed to update the retention rule'),
        })
      }
    />
  );
}
