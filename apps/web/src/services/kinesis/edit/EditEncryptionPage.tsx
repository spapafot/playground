import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { EditStreamPage } from './EditStreamPage';
import { type SettingDefinition, SettingForm } from './SettingForm';

const AWS_MANAGED_KEY = 'alias/aws/kinesis';

interface EncryptionValues {
  isEnabled: boolean;
  usesAwsKey: boolean;
  /** Only for a key of the account. */
  keyId: string;
}

const DEFINITION: SettingDefinition<'encryption', EncryptionValues> = {
  setting: 'encryption',
  label: 'encryption',
  title: (name) => `Edit encryption for ${name}`,
  read: (stream) => stream.encryptionKeyId,
  toValues: (keyId) => {
    const usesAwsKey = keyId === null || keyId === AWS_MANAGED_KEY;
    return { isEnabled: keyId !== null, usesAwsKey, keyId: usesAwsKey ? '' : (keyId ?? '') };
  },
  toSetting: ({ isEnabled, usesAwsKey, keyId }) => {
    if (!isEnabled) return null;
    return usesAwsKey ? AWS_MANAGED_KEY : keyId.trim();
  },
  findError: ({ isEnabled, usesAwsKey, keyId }) =>
    isEnabled && !usesAwsKey && !keyId.trim() ? 'Choose or enter an AWS KMS key.' : undefined,
  describe: ({ isEnabled, usesAwsKey, keyId }) => ({
    'Server-side encryption': isEnabled ? 'Enabled' : 'Disabled',
    ...(isEnabled && { 'AWS KMS key': usesAwsKey ? AWS_MANAGED_KEY : keyId }),
  }),
};

export function EditEncryptionPage() {
  return (
    <EditStreamPage>
      {(openedWith) => (
        <SettingForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change, errorText }) => (
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic="Encryption" />}>
                  Encryption
                </Header>
              }
            >
              <SpaceBetween size="l">
                <Checkbox
                  checked={values.isEnabled}
                  description="Kinesis Data Stream uses AWS Key Management Service (KMS) to encrypt your data. You can choose the AWS managed customer master key (CMK) to encrypt your data or specify a customer-managed CMK."
                  onChange={({ detail }) => change({ isEnabled: detail.checked })}
                >
                  Enable server-side encryption
                </Checkbox>
                {values.isEnabled && (
                  <FormField label="Encryption key">
                    <RadioGroup
                      value={values.usesAwsKey ? 'aws' : 'customer'}
                      items={[
                        {
                          value: 'aws',
                          label: 'Use AWS managed CMK',
                          description: 'Kinesis uses the key aws/kinesis of this account.',
                        },
                        { value: 'customer', label: 'Use customer-managed CMK' },
                      ]}
                      onChange={({ detail }) => change({ usesAwsKey: detail.value === 'aws' })}
                    />
                  </FormField>
                )}
                {values.isEnabled && !values.usesAwsKey && (
                  <KmsKeyField
                    value={values.keyId}
                    errorText={errorText}
                    onChange={(keyId) => change({ keyId })}
                  />
                )}
              </SpaceBetween>
            </Container>
          )}
        </SettingForm>
      )}
    </EditStreamPage>
  );
}
