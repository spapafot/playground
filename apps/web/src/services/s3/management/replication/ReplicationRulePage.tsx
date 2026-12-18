import { useState } from 'react';

import { suggestRoleName } from '../../../../components/service-role';
import { EditConfigurationPage } from '../../components/EditConfigurationPage';
import { SettingForm } from '../../components/SettingForm';
import { s3Paths } from '../../s3-paths';
import type { Section } from '../../s3-types';
import { useBucketLocation } from '../../use-bucket-location';
import { useSaveBucketSetting } from '../../use-save-bucket-setting';
import { managementApi, useBucketManagement } from '../management-api';
import type {
  BucketManagement,
  ReplicationConfiguration,
  ReplicationRule,
  SaveReplicationRuleInput,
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
}

function ReplicationRuleForm({ rule, configuration }: ReplicationRuleFormProps) {
  const { bucketName } = useBucketLocation();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [draft, setDraft] = useState(() =>
    toReplicationDraft(rule, configuration, defaultRoleName),
  );
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'management');
  const { save, isSaving, errorText } = useSaveBucketSetting<SaveReplicationRuleInput>({
    bucketName,
    save: (input) => managementApi.saveReplicationRule(bucketName, input, rule?.name),
    successText: `Successfully ${rule ? 'edited' : 'created'} replication rule "${draft.name.trim()}".`,
    returnPath,
  });
  const otherRules = configuration.rules.filter(({ name }) => name !== rule?.name);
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
  return replication.status === 'ok'
    ? { status: 'ok', value: replication.value.rules }
    : replication;
}

export function ReplicationRulePage() {
  const { bucketName } = useBucketLocation();
  const query = useBucketManagement(bucketName);
  const replication = query.data?.replication;
  const roleArn = replication?.status === 'ok' ? replication.value.roleArn : '';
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
      {(rule, rules) => <ReplicationRuleForm rule={rule} configuration={{ roleArn, rules }} />}
    </EditConfigurationPage>
  );
}
