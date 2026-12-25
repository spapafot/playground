import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { SettingForm } from '../components/SettingForm';
import { objectActionsApi } from '../object-actions/object-actions-api';
import { LEGAL_HOLD_DESCRIPTION } from '../object-lock-retention';
import { s3Paths } from '../s3-paths';
import type { ObjectRef } from '../s3-types';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { ObjectSettingPage } from './ObjectSettingPage';

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';

interface LegalHoldFormProps {
  bucketName: string;
  object: ObjectRef;
  isEnabled: boolean;
}

function LegalHoldForm({ bucketName, object, isEnabled }: LegalHoldFormProps) {
  const [value, setValue] = useState(isEnabled ? ENABLE_VALUE : DISABLE_VALUE);
  const returnPath = s3Paths.object(bucketName, object);
  const { save, isSaving, errorText } = useSaveBucketSetting<boolean>({
    bucketName,
    save: (enabled) => objectActionsApi.putLegalHold(bucketName, object, enabled),
    successText: 'Successfully edited legal hold.',
    returnPath,
    openedInput: isEnabled,
  });

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      onSave={() => save(value === ENABLE_VALUE)}
    >
      <Container
        header={
          <Header variant="h2" description={LEGAL_HOLD_DESCRIPTION}>
            Object Lock legal hold
          </Header>
        }
      >
        <FormField label="Legal hold">
          <RadioGroup
            value={value}
            items={[
              { value: DISABLE_VALUE, label: 'Disable' },
              { value: ENABLE_VALUE, label: 'Enable' },
            ]}
            onChange={({ detail }) => setValue(detail.value)}
          />
        </FormField>
      </Container>
    </SettingForm>
  );
}

export function EditLegalHoldPage() {
  return (
    <ObjectSettingPage title="Edit legal hold">
      {(bucketName, object, { legalHold }) => (
        <LegalHoldForm bucketName={bucketName} object={object} isEnabled={legalHold} />
      )}
    </ObjectSettingPage>
  );
}
