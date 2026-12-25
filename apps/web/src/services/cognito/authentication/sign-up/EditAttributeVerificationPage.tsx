import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import { cognitoKeys } from '../../cognito-queries';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import {
  ATTRIBUTES_BY_VERIFY_OPTION,
  ATTRIBUTES_TO_VERIFY_LABELS,
  type AttributesToVerifyOption,
  attributesToVerifyOption,
  VERIFIABLE_ATTRIBUTE_LABELS,
} from '../authentication-format';
import type { AttributeVerificationSettings, VerifiableAttribute } from '../authentication-types';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

const VERIFY_OPTIONS: readonly AttributesToVerifyOption[] = [
  'email',
  'phone_number',
  'phone_number-or-email',
];
const DEFAULT_VERIFY_OPTION: AttributesToVerifyOption = 'email';

function AttributeVerificationForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signUp');
  const currentOption = attributesToVerifyOption(pool.autoVerifiedAttributes);
  const hasSms = pool.smsConfiguration !== null;
  const [autoVerify, setAutoVerify] = useState(currentOption !== null);
  const [verifyOption, setVerifyOption] = useState<AttributesToVerifyOption>(
    currentOption ?? DEFAULT_VERIFY_OPTION,
  );
  const loadedVerified = currentOption ? ATTRIBUTES_BY_VERIFY_OPTION[currentOption] : [];
  const opened: AttributeVerificationSettings = {
    attributesToVerify: loadedVerified,
    attributesRequireVerificationBeforeUpdate: loadedVerified.filter((attribute) =>
      pool.attributesRequireVerificationBeforeUpdate.includes(attribute),
    ),
  };
  const [keptAttributes, setKeptAttributes] = useState<VerifiableAttribute[]>(
    opened.attributesRequireVerificationBeforeUpdate,
  );
  const [keepOriginal, setKeepOriginal] = useState(keptAttributes.length > 0);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const loaded = useLoadedState(cognitoKeys.userPool(pool.id), pool);
  const { submit, isSaving, failure } = useSettingsSave(
    authenticationApi.setAttributeVerification,
    {
      poolId: pool.id,
      returnPath,
      successMessage: `Attribute verification for user pool ${pool.name} updated.`,
      failureHeader: 'Failed to update attribute verification',
      onRefused: loaded.reloadAfter,
    },
  );
  const verified = autoVerify ? ATTRIBUTES_BY_VERIFY_OPTION[verifyOption] : [];
  // Only attributes that Cognito verifies can keep their original value until verified
  const kept = verified.filter((attribute) => keptAttributes.includes(attribute));
  const keptError =
    autoVerify && keepOriginal && kept.length === 0 ? 'Choose at least one attribute.' : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (keptError) return;
    const edited: AttributeVerificationSettings = {
      attributesToVerify: verified,
      attributesRequireVerificationBeforeUpdate: autoVerify && keepOriginal ? kept : [],
    };
    const changes = changesSince(opened, edited);
    const { autoVerifiedAttributes, attributesRequireVerificationBeforeUpdate } = loaded.state;
    submit(
      changes && {
        ...(loaded.hasChanged ? edited : changes),
        loaded: {
          attributesToVerify: autoVerifiedAttributes,
          attributesRequireVerificationBeforeUpdate,
        },
      },
    );
  }

  function toggleKept(attribute: VerifiableAttribute, checked: boolean): void {
    setKeptAttributes((previous) =>
      checked ? [...previous, attribute] : previous.filter((name) => name !== attribute),
    );
  }

  return (
    <SettingsForm
      title="Edit attribute verification and user account confirmation"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container
        header={<Header variant="h2">Cognito-assisted verification and confirmation</Header>}
      >
        <SpaceBetween size="l">
          <Checkbox
            checked={autoVerify}
            description="Cognito sends a code or a link when a user signs up or changes an attribute. Turn it off to verify attributes and confirm users yourself."
            onChange={({ detail }) => setAutoVerify(detail.checked)}
          >
            Allow Cognito to automatically send messages to verify and confirm
          </Checkbox>
          {autoVerify && (
            <FormField
              label="Attributes to verify"
              constraintText={
                hasSms ? undefined : (
                  <>
                    Phone numbers need an SMS configuration. Set it up in{' '}
                    <RouterLink href={cognitoPaths.section(pool.id, 'authenticationMethods')}>
                      Authentication methods
                    </RouterLink>
                    .
                  </>
                )
              }
            >
              <RadioGroup
                ariaLabel="Attributes to verify"
                value={verifyOption}
                onChange={({ detail }) => setVerifyOption(detail.value as AttributesToVerifyOption)}
                items={VERIFY_OPTIONS.map((option) => ({
                  value: option,
                  label: ATTRIBUTES_TO_VERIFY_LABELS[option],
                  // The emulator refuses to verify phone numbers without an SMS configuration
                  disabled: option !== 'email' && !hasSms && option !== currentOption,
                }))}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Verifying attribute changes</Header>}>
        <SpaceBetween size="l">
          <Checkbox
            checked={autoVerify && keepOriginal}
            disabled={!autoVerify}
            description="Users keep signing in with the original value until they verify the new one. Requires Cognito-assisted verification."
            onChange={({ detail }) => setKeepOriginal(detail.checked)}
          >
            Keep original attribute value active when an update is pending
          </Checkbox>
          {autoVerify && keepOriginal && (
            <FormField
              label="Active attribute values when an update is pending"
              errorText={hasSubmitted ? keptError : undefined}
            >
              <SpaceBetween size="xs">
                {verified.map((attribute) => (
                  <Checkbox
                    key={attribute}
                    checked={kept.includes(attribute)}
                    onChange={({ detail }) => toggleKept(attribute, detail.checked)}
                  >
                    {VERIFIABLE_ATTRIBUTE_LABELS[attribute]}
                  </Checkbox>
                ))}
              </SpaceBetween>
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      {loaded.hasChanged && (
        <ChangedElsewhereAlert setting="The attribute verification">
          Save again to replace the attributes to verify and the ones that keep their original value
          with the ones on this page, or cancel to see them.
        </ChangedElsewhereAlert>
      )}
    </SettingsForm>
  );
}

export function EditAttributeVerificationPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => <AttributeVerificationForm pool={pool} />}
    </OpenedPoolSettings>
  );
}
