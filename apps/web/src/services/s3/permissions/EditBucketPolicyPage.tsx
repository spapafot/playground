import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { CopyableValue } from '../../../components/CopyableValue';
import { JsonEditor } from '../../../components/JsonEditor';
import { getJsonErrorText, isSameJson } from '../../../utils/json';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { formatJsonDocument } from '../json-document';
import { POLICY_DESCRIPTION } from './permission-descriptions';
import { permissionsApi } from './permissions-api';
import { addNewStatement } from './policy-statement';

const EDITOR_HEIGHT_PX = 400;

interface BucketPolicyFormProps {
  bucketName: string;
  current: string | null;
  reload: () => Promise<string | null | undefined>;
}

function BucketPolicyForm({ bucketName, current, reload }: BucketPolicyFormProps) {
  const [policyText, setPolicyText] = useState(formatJsonDocument(current));
  const returnPath = s3Paths.bucketTab(bucketName, 'permissions');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    string,
    string | null
  >({
    bucketName,
    openedWith: current,
    openedInput: isSameJson(policyText, current ?? '') ? policyText : undefined,
    reload,
    save: (input, stored) => permissionsApi.putPolicy(bucketName, input, stored),
    successText: 'Successfully edited bucket policy.',
    returnPath,
  });
  const isIncomplete = !policyText.trim() || getJsonErrorText(policyText) !== undefined;
  const textWithNewStatement = addNewStatement(policyText);

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      isSaveDisabled={isIncomplete}
      errorText={errorText}
      notice={hasChanged && <ChangedPolicyAlert policyName="bucket policy" storedPolicy={loaded} />}
      onSave={() => save(policyText)}
    >
      <Container
        header={
          <Header variant="h2" description={POLICY_DESCRIPTION}>
            Bucket policy
          </Header>
        }
      >
        <SpaceBetween size="l">
          <div>
            <Box variant="awsui-key-label">Bucket ARN</Box>
            <CopyableValue label="Bucket ARN" value={`arn:aws:s3:::${bucketName}`} />
          </div>
          <FormField label="Policy" stretch>
            <JsonEditor
              value={policyText}
              onChange={setPolicyText}
              ariaLabel="Policy"
              height={EDITOR_HEIGHT_PX}
            />
          </FormField>
          <Button
            iconName="add-plus"
            formAction="none"
            disabled={textWithNewStatement === null}
            onClick={() => setPolicyText(textWithNewStatement ?? policyText)}
          >
            Add new statement
          </Button>
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EditBucketPolicyPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit bucket policy"
      infoTopic="Bucket policies"
      query={useBucketPermissions(bucketName)}
      resourceLabel="bucket permissions"
      selectSection={(permissions) => permissions.policy}
    >
      {(policy, { reload }) => (
        <BucketPolicyForm bucketName={bucketName} current={policy} reload={reload} />
      )}
    </EditSettingPage>
  );
}
