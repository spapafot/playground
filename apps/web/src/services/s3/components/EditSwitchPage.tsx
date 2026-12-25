import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { BucketProperties, Section } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { EditSettingPage } from './EditSettingPage';
import { SettingForm } from './SettingForm';

interface SwitchOption {
  label: string;
  description?: string;
}

export interface SwitchSetting {
  /** The setting's name on the tab, for example "Transfer acceleration". */
  name: string;
  description: ReactNode;
  fieldLabel: string;
  disableOption?: SwitchOption;
  enableOption?: SwitchOption;
  /** What to know before changing it. */
  note?: ReactNode;
  selectSection: (properties: BucketProperties) => Section<{ enabled: boolean }>;
  save: (bucketName: string, enabled: boolean) => Promise<void>;
}

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';

function SwitchForm({ setting, current }: { setting: SwitchSetting; current: boolean }) {
  const { bucketName } = useBucketLocation();
  const [enabled, setEnabled] = useState(current);
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText } = useSaveBucketSetting<boolean>({
    bucketName,
    save: (input) => setting.save(bucketName, input),
    successText: `Successfully edited ${setting.name}.`,
    returnPath,
    openedInput: current,
  });

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      onSave={() => save(enabled)}
    >
      <Container
        header={
          <Header variant="h2" description={setting.description}>
            {setting.name}
          </Header>
        }
      >
        <SpaceBetween size="l">
          {setting.note && <Alert type="info">{setting.note}</Alert>}
          <FormField label={setting.fieldLabel}>
            <RadioGroup
              value={enabled ? ENABLE_VALUE : DISABLE_VALUE}
              onChange={({ detail }) => setEnabled(detail.value === ENABLE_VALUE)}
              items={[
                { value: DISABLE_VALUE, label: 'Disable', ...setting.disableOption },
                { value: ENABLE_VALUE, label: 'Enable', ...setting.enableOption },
              ]}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

/** The edit page of a bucket setting that is only on or off. */
export function EditSwitchPage({ setting }: { setting: SwitchSetting }) {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title={`Edit ${setting.name}`}
      infoTopic={setting.name}
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={setting.selectSection}
    >
      {({ enabled }) => <SwitchForm setting={setting} current={enabled} />}
    </EditSettingPage>
  );
}
