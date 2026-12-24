import Alert from '@cloudscape-design/components/alert';
import { useState } from 'react';

import { ChangedSettingAlert } from '../../components/ChangedSettingAlert';
import { EditConfigurationPage } from '../../components/EditConfigurationPage';
import { SettingForm } from '../../components/SettingForm';
import { s3Paths } from '../../s3-paths';
import type { Section } from '../../s3-types';
import { useBucketLocation } from '../../use-bucket-location';
import { useSaveLoadedSetting } from '../../use-save-bucket-setting';
import { managementApi, useBucketManagement } from '../management-api';
import type { BucketManagement, LifecycleRule, LifecycleRuleInput } from '../management-types';
import {
  getLifecycleErrors,
  hasLifecycleErrors,
  type LifecycleDraft,
  toLifecycleDraft,
  toLifecycleRule,
} from './lifecycle-draft';
import { LifecycleActionChoices, LifecycleActionDetails } from './LifecycleActionSections';
import { LifecycleReviewSection } from './LifecycleReviewSection';
import { LifecycleScopeSection } from './LifecycleScopeSection';

interface LifecycleRuleFormProps {
  rule: LifecycleRule | undefined;
  otherNames: string[];
  reload: () => Promise<LifecycleRule | null | undefined>;
}

function LifecycleRuleForm({ rule, otherNames, reload }: LifecycleRuleFormProps) {
  const { bucketName } = useBucketLocation();
  const [draft, setDraft] = useState(() => toLifecycleDraft(rule));
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'management');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    LifecycleRuleInput,
    LifecycleRule | null
  >({
    bucketName,
    openedWith: rule ?? null,
    openedInput: rule && toLifecycleRule(toLifecycleDraft(rule)),
    reload,
    save: (input, stored) => managementApi.saveLifecycleRule(bucketName, input, rule?.name, stored),
    successText: `Successfully ${rule ? 'edited' : 'created'} lifecycle rule "${draft.name.trim()}".`,
    returnPath,
  });
  const errors = getLifecycleErrors(draft, otherNames);
  const sectionProps = {
    draft,
    onChange: (change: Partial<LifecycleDraft>) => setDraft({ ...draft, ...change }),
    errors: showErrors ? errors : undefined,
  };

  function submit(): void {
    setShowErrors(true);
    if (!hasLifecycleErrors(errors)) save(toLifecycleRule(draft));
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel={rule ? undefined : 'Create rule'}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert setting="The lifecycle rule" isDeleted={loaded === null} />
        )
      }
      onSave={submit}
    >
      <LifecycleScopeSection {...sectionProps} />
      <LifecycleActionChoices {...sectionProps} />
      <LifecycleActionDetails {...sectionProps} />
      <LifecycleReviewSection rule={toLifecycleRule(draft)} />
    </SettingForm>
  );
}

function selectRules({ lifecycle }: BucketManagement): Section<LifecycleRule[]> {
  return lifecycle.status === 'ok' ? { status: 'ok', value: lifecycle.value.rules } : lifecycle;
}

export function LifecycleRulePage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditConfigurationPage
      itemLabel="lifecycle rule"
      infoTopic="Lifecycle rules"
      query={useBucketManagement(bucketName)}
      resourceLabel="lifecycle rules"
      selectSection={selectRules}
      getName={(rule) => rule.name}
      tabId="management"
    >
      {(rule, rules, reload) =>
        rule?.usesDates ? (
          <Alert type="info" header="This rule can't be edited here">
            The rule acts on a fixed date. Only the AWS CLI and the AWS SDKs can change such rules.
          </Alert>
        ) : (
          <LifecycleRuleForm
            rule={rule}
            otherNames={rules.map(({ name }) => name).filter((name) => name !== rule?.name)}
            reload={reload}
          />
        )
      }
    </EditConfigurationPage>
  );
}
