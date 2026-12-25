import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { JsonBlock } from '../../../components/JsonBlock';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { OpenedPoolSettings } from '../authentication/components/PoolSettingsContent';
import { SettingsForm } from '../authentication/components/SettingsForm';
import { useSettingsSave } from '../authentication/components/use-settings-save';
import { cognitoPaths } from '../cognito-paths';
import type { UserPoolDetail } from '../cognito-types';
import { KEY_TYPE_NAMES } from './pool-names';
import { poolsApi } from './pools-api';
import type { EncryptionKeyInput } from './pools-types';

type KeyType = UserPoolDetail['keyConfiguration']['keyType'];

const KEY_ARN_PATTERN = /^arn:[^:]+:kms:[^:]+:\d{12}:key\/[\w-]+$/;

const KEY_POLICY_STATEMENT = JSON.stringify(
  {
    Sid: 'AllowCognito',
    Effect: 'Allow',
    Principal: { Service: 'cognito-idp.amazonaws.com' },
    Action: ['kms:DescribeKey', 'kms:Decrypt', 'kms:GenerateDataKey*', 'kms:ReEncrypt*'],
    Resource: '*',
  },
  null,
  2,
);

function validateKeyArn(arn: string): string | undefined {
  if (arn === '') return 'Choose a KMS key.';
  return KEY_ARN_PATTERN.test(arn)
    ? undefined
    : 'Choose a key or enter its ARN. Cognito does not take a key ID or an alias.';
}

function EncryptionForm({ pool }: { pool: UserPoolDetail }) {
  const opened = pool.keyConfiguration;
  const [keyType, setKeyType] = useState<KeyType>(opened.keyType);
  const [kmsKeyArn, setKmsKeyArn] = useState(opened.kmsKeyArn ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnPath = cognitoPaths.section(pool.id, 'userPoolSecurity');
  const { submit, isSaving, failure } = useSettingsSave(poolsApi.setEncryptionKey, {
    poolId: pool.id,
    returnPath,
    successMessage: `Encryption at rest for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update encryption at rest',
  });
  const isCustomerManaged = keyType === 'CUSTOMER_MANAGED_KEY';
  const error = isCustomerManaged ? validateKeyArn(kmsKeyArn.trim()) : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    const edited: EncryptionKeyInput = isCustomerManaged
      ? { keyType: 'CUSTOMER_MANAGED_KEY', kmsKeyArn: kmsKeyArn.trim() }
      : { keyType: 'AWS_OWNED_KEY' };
    const isUnchanged =
      edited.keyType === opened.keyType && (edited.kmsKeyArn ?? null) === opened.kmsKeyArn;
    if (error && !isUnchanged) return;
    submit(isUnchanged ? undefined : edited);
  }

  return (
    <SettingsForm
      title="Edit encryption at rest"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Encryption at rest</Header>}>
        <SpaceBetween size="l">
          <FormField label="Encryption key type">
            <RadioGroup
              ariaLabel="Encryption key type"
              value={keyType}
              items={[
                {
                  value: 'AWS_OWNED_KEY',
                  label: KEY_TYPE_NAMES.AWS_OWNED_KEY,
                  description: 'Cognito owns and manages the key.',
                },
                {
                  value: 'CUSTOMER_MANAGED_KEY',
                  label: KEY_TYPE_NAMES.CUSTOMER_MANAGED_KEY,
                  description: 'You create, own and manage the key in AWS KMS.',
                },
              ]}
              onChange={({ detail }) => setKeyType(detail.value as KeyType)}
            />
          </FormField>
          {isCustomerManaged && (
            <KmsKeyField
              value={kmsKeyArn}
              description="Choose a key or enter its ARN. The key policy must let Cognito use the key."
              errorText={hasSubmitted ? error : undefined}
              onChange={setKmsKeyArn}
            />
          )}
          {isCustomerManaged && (
            <ExpandableSection headerText="Key policy statement for Cognito">
              <JsonBlock text={KEY_POLICY_STATEMENT} label="Key policy statement" showCopyButton />
            </ExpandableSection>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditEncryptionPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => <EncryptionForm pool={pool} />}
    </OpenedPoolSettings>
  );
}
