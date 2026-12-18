import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { formatJsonDocument, parseJsonRules } from '../json-document';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { getCorsRulesError } from './cors-rules';
import { CORS_DESCRIPTION } from './permission-descriptions';
import { permissionsApi } from './permissions-api';

const EDITOR_HEIGHT_PX = 400;
const CORS_NAME = 'Cross-origin resource sharing (CORS)';

function CorsForm({ bucketName, current }: { bucketName: string; current: string | null }) {
  const [corsText, setCorsText] = useState(formatJsonDocument(current));
  const returnPath = s3Paths.bucketTab(bucketName, 'permissions');
  const { save, isSaving, errorText } = useSaveBucketSetting<unknown[]>({
    bucketName,
    save: (rules) => permissionsApi.putCors(bucketName, rules),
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
      {(cors) => <CorsForm bucketName={bucketName} current={cors} />}
    </EditSettingPage>
  );
}
