import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { EssentialsPlanNote } from '../../components/EssentialsPlanNote';
import { EditFormLoader } from '../../EditFormLoader';
import { authenticationApi } from '../authentication-api';
import { useSessionTracking } from '../authentication-queries';
import type { SessionTracking } from '../authentication-types';
import { OptionCheckbox } from '../components/OptionCheckbox';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

const MAX_SESSIONS_PER_USER = 100;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

function validateLimit(text: string): string | undefined {
  const limit = Number(text);
  const isValid =
    WHOLE_NUMBER_PATTERN.test(text.trim()) && limit >= 1 && limit <= MAX_SESSIONS_PER_USER;
  return isValid ? undefined : `Enter a whole number from 1 to ${MAX_SESSIONS_PER_USER}.`;
}

interface SessionTrackingFormProps {
  pool: UserPoolDetail;
  sessionTracking: SessionTracking;
}

function SessionTrackingForm({ pool, sessionTracking }: SessionTrackingFormProps) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const [isEnabled, setIsEnabled] = useState(sessionTracking.isEnabled);
  const [limit, setLimit] = useState(String(sessionTracking.maxSessionsPerUser));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setSessionTracking, {
    poolId: pool.id,
    returnPath,
    successMessage: `Session tracking for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update session tracking',
  });
  // The limit is not on the form while tracking is off, so it stays as it is
  const limitError = isEnabled ? validateLimit(limit) : undefined;
  const isLite = pool.tier === 'LITE';

  function onSubmit(): void {
    setHasSubmitted(true);
    if (limitError) return;
    submit(
      changesSince<SessionTracking>(sessionTracking, {
        isEnabled,
        maxSessionsPerUser: isEnabled ? Number(limit) : sessionTracking.maxSessionsPerUser,
      }),
    );
  }

  return (
    <SettingsForm
      title="Edit session tracking"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Session tracking</Header>}>
        <SpaceBetween size="l">
          <FormField label="User session tracking">
            <OptionCheckbox
              label="Track the sessions of users"
              description="Cognito keeps a record of each sign-in, starting with the next one. If the user pool has a domain, it needs the managed login branding version."
              checked={isEnabled}
              // Cognito refuses every change on Lite, turning tracking off included
              isLocked={isLite}
              hint={isLite ? <EssentialsPlanNote poolId={pool.id} /> : undefined}
              onChange={setIsEnabled}
            />
          </FormField>
          {isEnabled && (
            <FormField
              label="Maximum active token sessions per user"
              description="A sign-in above the limit ends the token session of the user that was used least recently."
              constraintText={`From 1 to ${MAX_SESSIONS_PER_USER}, across all app clients.`}
              errorText={hasSubmitted ? limitError : undefined}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={limit}
                disabled={isLite}
                onChange={({ detail }) => setLimit(detail.value)}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditSessionTrackingPage() {
  const { poolId = '' } = useParams();
  const sessionTracking = useSessionTracking(poolId);
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <EditFormLoader query={sessionTracking} resourceLabel="session tracking">
          {(opened) => <SessionTrackingForm pool={pool} sessionTracking={opened} />}
        </EditFormLoader>
      )}
    </OpenedPoolSettings>
  );
}
