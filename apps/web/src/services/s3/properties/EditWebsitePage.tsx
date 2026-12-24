import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { StaticWebsite, StaticWebsiteInput } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { propertiesApi } from './properties-api';
import { STATIC_WEBSITE_DESCRIPTION } from './property-descriptions';
import { getWebsiteErrors, toWebsiteDraft, toWebsiteInput } from './website-draft';
import { WebsiteFields } from './WebsiteFields';

const TITLE = 'Static website hosting';
const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';
const PUBLIC_CONTENT_NOTE =
  'For your customers to access content at the website endpoint, you must make all your content ' +
  'publicly readable. To do so, edit the Block Public Access settings of the bucket and add a ' +
  'bucket policy.';

interface WebsiteFormProps {
  bucketName: string;
  current: StaticWebsite | null;
  reload: () => Promise<StaticWebsite | null | undefined>;
}

function WebsiteForm({ bucketName, current, reload }: WebsiteFormProps) {
  const [isEnabled, setIsEnabled] = useState(current !== null);
  const [draft, setDraft] = useState(() => toWebsiteDraft(current));
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    StaticWebsiteInput | null,
    StaticWebsite | null
  >({
    bucketName,
    openedWith: current,
    openedInput: current && toWebsiteInput(toWebsiteDraft(current)),
    reload,
    save: (input, stored) =>
      input
        ? propertiesApi.putWebsite(bucketName, input, stored)
        : propertiesApi.deleteWebsite(bucketName, stored),
    successText: 'Successfully edited static website hosting.',
    returnPath,
  });
  const errors = getWebsiteErrors(draft);

  function submit(): void {
    setShowErrors(true);
    if (!isEnabled) {
      save(null);
    } else if (Object.keys(errors).length === 0) {
      save(toWebsiteInput(draft));
    }
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      notice={hasChanged && <ChangedSettingAlert setting={TITLE} isDeleted={loaded === null} />}
      onSave={submit}
    >
      <Container
        header={
          <Header variant="h2" description={STATIC_WEBSITE_DESCRIPTION}>
            {TITLE}
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label={TITLE}>
            <RadioGroup
              value={isEnabled ? ENABLE_VALUE : DISABLE_VALUE}
              items={[
                { value: DISABLE_VALUE, label: 'Disable' },
                { value: ENABLE_VALUE, label: 'Enable' },
              ]}
              onChange={({ detail }) => setIsEnabled(detail.value === ENABLE_VALUE)}
            />
          </FormField>
          {isEnabled && (
            <SpaceBetween size="l">
              <WebsiteFields value={draft} onChange={setDraft} errors={showErrors ? errors : {}} />
              <Alert type="info">{PUBLIC_CONTENT_NOTE}</Alert>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EditWebsitePage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit static website hosting"
      infoTopic={TITLE}
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={(properties) => properties.website}
    >
      {(website, { reload }) => (
        <WebsiteForm bucketName={bucketName} current={website} reload={reload} />
      )}
    </EditSettingPage>
  );
}
