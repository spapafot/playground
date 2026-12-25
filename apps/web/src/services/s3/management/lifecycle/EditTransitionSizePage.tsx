import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { NotFoundState } from '../../../../components/NotFoundState';
import { EditSettingPage } from '../../components/EditSettingPage';
import { SettingForm } from '../../components/SettingForm';
import { s3Paths } from '../../s3-paths';
import { useBucketLocation } from '../../use-bucket-location';
import { useSaveBucketSetting } from '../../use-save-bucket-setting';
import { managementApi, useBucketManagement } from '../management-api';
import type { TransitionMinimumSize } from '../management-types';
import { TRANSITION_SIZE_LABEL, TRANSITION_SIZE_OPTIONS } from './transition-minimum-size';

function TransitionSizeForm({ current }: { current: TransitionMinimumSize }) {
  const { bucketName } = useBucketLocation();
  const [size, setSize] = useState(current);
  const returnPath = s3Paths.bucketTab(bucketName, 'management');
  const { save, isSaving, errorText } = useSaveBucketSetting<TransitionMinimumSize>({
    bucketName,
    save: (input) => managementApi.putTransitionMinimumSize(bucketName, input),
    successText: 'Successfully edited the default minimum object size for transitions.',
    returnPath,
    openedInput: current,
  });

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      onSave={() => save(size)}
    >
      <Container>
        <FormField
          label={TRANSITION_SIZE_LABEL}
          description="A rule with an object size filter of its own doesn't use this default."
        >
          <RadioGroup
            value={size}
            items={TRANSITION_SIZE_OPTIONS}
            onChange={({ detail }) => setSize(detail.value as TransitionMinimumSize)}
          />
        </FormField>
      </Container>
    </SettingForm>
  );
}

export function EditTransitionSizePage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit default minimum object size for transitions"
      infoTopic={TRANSITION_SIZE_LABEL}
      query={useBucketManagement(bucketName)}
      resourceLabel="lifecycle rules"
      selectSection={({ lifecycle }) => lifecycle}
    >
      {({ transitionMinimumSize, rules }) =>
        // S3 keeps the default with the rules and refuses a configuration without rules
        rules.length > 0 ? (
          <TransitionSizeForm current={transitionMinimumSize} />
        ) : (
          <NotFoundState
            title="No lifecycle rules"
            message="S3 keeps the default minimum object size with the lifecycle rules, so create a rule first."
            backHref={s3Paths.createConfiguration(bucketName, 'lifecycle')}
            backText="Create lifecycle rule"
          />
        )
      }
    </EditSettingPage>
  );
}
