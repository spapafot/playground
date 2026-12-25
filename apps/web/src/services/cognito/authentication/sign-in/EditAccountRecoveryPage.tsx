import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import { RECOVERY_DELIVERY_LABELS, recoveryDeliveryMethod } from '../authentication-format';
import type { RecoveryDeliveryMethod } from '../authentication-types';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

const DELIVERY_METHODS: readonly RecoveryDeliveryMethod[] = [
  'email-only',
  'sms-only',
  'email-then-sms',
  'sms-then-email',
];
const DEFAULT_DELIVERY_METHOD: RecoveryDeliveryMethod = 'email-only';

function AccountRecoveryForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const currentMethod = recoveryDeliveryMethod(pool);
  const [enabled, setEnabled] = useState(currentMethod !== null);
  const [deliveryMethod, setDeliveryMethod] = useState<RecoveryDeliveryMethod>(
    currentMethod ?? DEFAULT_DELIVERY_METHOD,
  );
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setAccountRecovery, {
    poolId: pool.id,
    returnPath,
    successMessage: `User account recovery for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update user account recovery',
  });

  function onSubmit(): void {
    const method = enabled ? deliveryMethod : null;
    if (method === currentMethod) submit(undefined);
    else submit(method ? { enabled: true, deliveryMethod: method } : { enabled: false });
  }

  return (
    <SettingsForm
      title="Edit user account recovery"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">User account recovery</Header>}>
        <SpaceBetween size="l">
          <FormField label="Self-service account recovery">
            <Checkbox
              checked={enabled}
              description="Users who forget their password can reset it with a code sent by email or SMS. Without it, only an administrator can reset a password."
              onChange={({ detail }) => setEnabled(detail.checked)}
            >
              Enable self-service account recovery
            </Checkbox>
          </FormField>
          {enabled && (
            <FormField
              label="Recovery message delivery method"
              description="SMS messages need the SMS configuration of the Authentication methods page."
            >
              <RadioGroup
                ariaLabel="Recovery message delivery method"
                value={deliveryMethod}
                onChange={({ detail }) => setDeliveryMethod(detail.value as RecoveryDeliveryMethod)}
                items={DELIVERY_METHODS.map((value) => ({
                  value,
                  label: RECOVERY_DELIVERY_LABELS[value],
                }))}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditAccountRecoveryPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => <AccountRecoveryForm pool={pool} />}
    </OpenedPoolSettings>
  );
}
