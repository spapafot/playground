import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { WebAclField } from '../../../../components/WebAclField';
import { OpenedPoolSettings } from '../../authentication/components/PoolSettingsContent';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { useSettingsSave } from '../../authentication/components/use-settings-save';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
import { securityApi } from '../security-api';
import { useWebAcl } from '../security-queries';
import type { WebAclSummary } from '../security-types';

function WebAclForm({ pool, webAcl }: { pool: UserPoolDetail; webAcl: WebAclSummary | null }) {
  const [isActive, setIsActive] = useState(webAcl !== null);
  const [chosenArn, setChosenArn] = useState(webAcl?.arn ?? null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnPath = cognitoPaths.section(pool.id, 'awsWaf');
  const { submit, isSaving, failure } = useSettingsSave(securityApi.setWebAcl, {
    poolId: pool.id,
    returnPath,
    successMessage: `AWS WAF settings for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the AWS WAF settings',
  });
  const error = isActive && !chosenArn ? 'Choose a web ACL.' : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (error) return;
    const edited = isActive ? chosenArn : null;
    submit(edited === (webAcl?.arn ?? null) ? undefined : edited);
  }

  return (
    <SettingsForm
      title="Edit AWS WAF"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Use AWS WAF web ACLs to monitor requests to your user pool."
          >
            WAF settings
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Checkbox
            checked={isActive}
            description="The web ACL allows, blocks or counts the requests to the user pool API and to the managed login pages."
            onChange={({ detail }) => setIsActive(detail.checked)}
          >
            Use AWS WAF with your user pool
          </Checkbox>
          {isActive && (
            <WebAclField
              label="AWS WAF web ACL"
              value={chosenArn}
              errorText={hasSubmitted ? error : undefined}
              onChange={setChosenArn}
            />
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditWebAclPage() {
  const { poolId = '' } = useParams();
  const webAcl = useWebAcl(poolId);
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <EditFormLoader query={webAcl} resourceLabel="web ACL">
          {(openedWebAcl) => <WebAclForm pool={pool} webAcl={openedWebAcl} />}
        </EditFormLoader>
      )}
    </OpenedPoolSettings>
  );
}
