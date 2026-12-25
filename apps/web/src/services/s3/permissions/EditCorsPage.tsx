import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { formatJsonDocument, parseJsonRules } from '../json-document';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { getCorsRulesError } from './cors-rules';
import { CORS_DESCRIPTION } from './permission-descriptions';
import { permissionsApi } from './permissions-api';

const EDITOR_HEIGHT_PX = 400;
const CORS_NAME = 'Cross-origin resource sharing (CORS)';

interface CorsFormProps {
  bucketName: string;
  current: string | null;
  reload: () => Promise<string | null | undefined>;
}

function CorsForm({ bucketName, current, reload }: CorsFormProps) {
  const [corsText, setCorsText] = useState(formatJsonDocument(current));
  const returnPath = s3Paths.bucketTab(bucketName, 'permissions');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    unknown[],
    string | null
  >({
    bucketName,
    openedWith: current,
    openedInput: parseJsonRules(current ?? '', 'CORS configuration').rules,
    reload,
    save: (rules, stored) => permissionsApi.putCors(bucketName, rules, stored),
    successText: 'Successfully edited cross-origin resource sharing (CORS).',
    returnPath,
  });
  const parsed = parseJsonRules(corsText, 'CORS configuration');
  const rulesError = parsed.errorText ?? getCorsRulesError(parsed.rules);

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      isSaveDisabled={rulesError !== null}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert
            setting="The CORS configuration"
            isDeleted={loaded === null}
            storedJson={loaded}
          />
        )
      }
      onSave={() => save(parsed.rules)}
    >
      <Container
        header={
          <Header variant="h2" description={CORS_DESCRIPTION}>
            {CORS_NAME}
          </Header>
        }
      >
        <JsonEditor
          value={corsText}
          onChange={setCorsText}
          ariaLabel={CORS_NAME}
          height={EDITOR_HEIGHT_PX}
          errorText={rulesError ?? undefined}
        />
      </Container>
    </SettingForm>
  );
}

export function EditCorsPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit cross-origin resource sharing (CORS)"
      infoTopic="CORS"
      query={useBucketPermissions(bucketName)}
      resourceLabel="bucket permissions"
      selectSection={(permissions) => permissions.cors}
    >
      {(cors, { reload }) => <CorsForm bucketName={bucketName} current={cors} reload={reload} />}
    </EditSettingPage>
  );
}
