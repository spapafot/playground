import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import { ACR_LEVELS, defaultAcrValue } from '../authentication-format';
import type { AcrLevel, AcrLevelValues } from '../authentication-types';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

// What the emulator accepts in an AcrValue: printable ASCII without spaces, " and \
const ACR_VALUE_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]+$/;
const MAX_ACR_VALUE_LENGTH = 64;

export function validateAcrValue(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (trimmed.length > MAX_ACR_VALUE_LENGTH) return `Up to ${MAX_ACR_VALUE_LENGTH} characters.`;
  return ACR_VALUE_PATTERN.test(trimmed)
    ? undefined
    : 'Use printable characters without spaces, quotation marks or backslashes.';
}

function AcrForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const [values, setValues] = useState<Record<AcrLevel, string>>({
    '1': pool.acrConfiguration['1'] ?? '',
    '2': pool.acrConfiguration['2'] ?? '',
    '3': pool.acrConfiguration['3'] ?? '',
    '4': pool.acrConfiguration['4'] ?? '',
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving } = useSettingsSave(authenticationApi.setAcr, {
    poolId: pool.id,
    returnPath,
    successMessage: `ACR configuration for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the ACR configuration',
  });
  const errors = ACR_LEVELS.map((level) => validateAcrValue(values[level]));

  function onSubmit(): void {
    setHasSubmitted(true);
    if (errors.some((error) => error !== undefined)) return;
    const levels: AcrLevelValues = {};
    for (const level of ACR_LEVELS) {
      const value = values[level].trim();
      if (value !== '') levels[level] = value;
    }
    submit(levels);
  }

  return (
    <SettingsForm
      title="Edit ACR configuration"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      onSubmit={onSubmit}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Define custom URI values for each authentication assurance level. These values appear in the acr claim in ID tokens."
          >
            ACR configuration
          </Header>
        }
      >
        <SpaceBetween size="l">
          {ACR_LEVELS.map((level, index) => (
            <FormField
              key={level}
              label={`Level ${level}`}
              constraintText={`Up to ${MAX_ACR_VALUE_LENGTH} characters. Leave empty to use ${defaultAcrValue(level)}.`}
              errorText={hasSubmitted ? errors[index] : undefined}
            >
              <Input
                value={values[level]}
                placeholder={defaultAcrValue(level)}
                onChange={({ detail }) =>
                  setValues((previous) => ({ ...previous, [level]: detail.value }))
                }
              />
            </FormField>
          ))}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditAcrPage() {
  const { poolId = '' } = useParams();
  return (
    <PoolSettingsContent poolId={poolId}>{(pool) => <AcrForm pool={pool} />}</PoolSettingsContent>
  );
}
