import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

function SelfRegistrationForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signUp');
  const isEnabledNow = !pool.allowAdminCreateUserOnly;
  const [enabled, setEnabled] = useState(isEnabledNow);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setSelfRegistration, {
    poolId: pool.id,
    returnPath,
    successMessage: `Self-service sign-up for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update self-service sign-up',
  });

  return (
    <SettingsForm
      title="Edit self-service sign-up"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={() => submit(enabled === isEnabledNow ? undefined : enabled)}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Choose whether new users of your app can register for an account themselves."
          >
            Self-service sign-up
          </Header>
        }
      >
        {/* The setup wizard's wording for the same setting */}
        <Checkbox
          checked={enabled}
          description='Display a "Sign up" link on the sign-in page in the hosted UI, and allow the use of public APIs to create new user accounts. When this feature is not enabled, federation and administrative API operations create user profiles.'
          onChange={({ detail }) => setEnabled(detail.checked)}
        >
          Enable self-registration
        </Checkbox>
      </Container>
    </SettingsForm>
  );
}

export function EditSelfRegistrationPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => <SelfRegistrationForm pool={pool} />}
    </OpenedPoolSettings>
  );
}
