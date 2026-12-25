import { useState } from 'react';

import { suggestRoleName } from '../../../../components/service-role';
import { ChangedSettingAlert } from '../../components/ChangedSettingAlert';
import { EditConfigurationPage } from '../../components/EditConfigurationPage';
import { SettingForm } from '../../components/SettingForm';
import { s3Paths } from '../../s3-paths';
import { mapSection, type Section } from '../../s3-types';
import { useBucketLocation } from '../../use-bucket-location';
import { useSaveLoadedSetting } from '../../use-save-bucket-setting';
import { managementApi, useBucketManagement } from '../management-api';
import type {
  BucketManagement,
  ReplicationConfiguration,
  ReplicationRule,
  LoadedReplication,
  ReplicationRuleChoice,
} from '../management-types';
import {
  getReplicationErrors,
  hasReplicationErrors,
  type ReplicationDraft,
  toReplicationDraft,
  toSaveReplicationInput,
} from './replication-draft';
import {
  AdditionalOptionsSection,
  ReplicaEncryptionSection,
  ReplicaStorageClassSection,
} from './ReplicationOptionSections';
import {
  DestinationSection,
  RoleSection,
  RuleConfigurationSection,
  SourceBucketSection,
} from './ReplicationTargetSections';

const ROLE_NAME_PREFIX = 's3-replication-role';

interface ReplicationRuleFormProps {
  rule: ReplicationRule | undefined;
  configuration: ReplicationConfiguration;
  reload: () => Promise<ReplicationConfiguration | undefined>;
}

/** What a save is compared with: the role of all rules, and the rule when it is edited. */
function toLoadedReplication(
  { roleArn, rules }: ReplicationConfiguration,
  editedName: string | undefined,
): LoadedReplication {
  if (editedName === undefined) return { roleArn };
  return { roleArn, rule: rules.find(({ name }) => name === editedName) ?? null };
}

function ReplicationRuleForm({ rule, configuration, reload }: ReplicationRuleFormProps) {
  const { bucketName } = useBucketLocation();
  // The role comes from the live query, and a save is compared with the one the page opened with
  const [opened] = useState(configuration);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [draft, setDraft] = useState(() =>
    toReplicationDraft(rule, configuration, defaultRoleName),
  );
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'management');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    ReplicationRuleChoice,
    LoadedReplication
  >({
    bucketName,
    openedWith: toLoadedReplication(opened, rule?.name),
    openedInput: rule && toSaveReplicationInput(toReplicationDraft(rule, opened, defaultRoleName)),
    reload: async () => {
      const newConfiguration = await reload();
      return newConfiguration && toLoadedReplication(newConfiguration, rule?.name);
    },
    save: (input, stored) =>
      managementApi.saveReplicationRule(bucketName, { ...input, loaded: stored }, rule?.name),
    successText: `Successfully ${rule ? 'edited' : 'created'} replication rule "${draft.name.trim()}".`,
    returnPath,
  });
  const otherRules = opened.rules.filter(({ name }) => name !== rule?.name);
  const errors = getReplicationErrors(draft, bucketName, otherRules);
  const sectionProps = {
    draft,
    onChange: (change: Partial<ReplicationDraft>) => setDraft({ ...draft, ...change }),
    errors: showErrors ? errors : undefined,
  };

  function submit(): void {
    setShowErrors(true);
    if (!hasReplicationErrors(errors)) save(toSaveReplicationInput(draft));
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel={rule ? undefined : 'Save'}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert
            setting={
              rule
                ? 'The replication rule or its IAM role'
                : 'The IAM role of the replication rules'
            }
            isDeleted={loaded.rule === null}
          />
        )
      }
      onSave={submit}
    >
      <RuleConfigurationSection {...sectionProps} />
      <SourceBucketSection {...sectionProps} bucketName={bucketName} />
      <DestinationSection {...sectionProps} />
      <RoleSection {...sectionProps} defaultRoleName={defaultRoleName} />
      <ReplicaEncryptionSection {...sectionProps} />
      <ReplicaStorageClassSection {...sectionProps} />
      <AdditionalOptionsSection {...sectionProps} />
    </SettingForm>
  );
}

function selectRules({ replication }: BucketManagement): Section<ReplicationRule[]> {
  return mapSection(replication, ({ rules }) => rules);
}

/** The role is kept beside the rules, so the page picks both from one read. */
function selectConfiguration(
  management: BucketManagement | undefined,
): ReplicationConfiguration | undefined {
  return management?.replication.status === 'ok' ? management.replication.value : undefined;
}

export function ReplicationRulePage() {
  const { bucketName } = useBucketLocation();
  const query = useBucketManagement(bucketName);
  const roleArn = selectConfiguration(query.data)?.roleArn ?? '';

  async function reload(): Promise<ReplicationConfiguration | undefined> {
    const { data, isError } = await query.refetch();
    return isError ? undefined : selectConfiguration(data);
  }

  return (
    <EditConfigurationPage
      itemLabel="replication rule"
      infoTopic="Replication rules"
      query={query}
      resourceLabel="replication rules"
      selectSection={selectRules}
      getName={(rule) => rule.name}
      tabId="management"
    >
      {(rule, rules) => (
        <ReplicationRuleForm rule={rule} configuration={{ roleArn, rules }} reload={reload} />
      )}
    </EditConfigurationPage>
  );
}
