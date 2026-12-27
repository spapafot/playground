import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { identityPaths } from '../identity/identity-paths';
import { useApiKeys } from '../identity/identity-queries';
import { identityMemoryPaths } from '../identity-memory/identity-memory-paths';
import { useOAuthClients } from '../identity-memory/identity-memory-queries';

const ENTER_ARN = { value: 'ENTER_ARN', label: 'Enter ARN' };

interface CredentialProviderFieldProps {
  /** The ARN, or empty when none was chosen. */
  value: string;
  onChange: (arn: string) => void;
  errorText?: string;
  /** Offers to use none, for example "No credentials". */
  noneLabel?: string;
}

interface ProviderTexts {
  label: string;
  /** What Outbound Auth calls them, for example "OAuth clients". */
  plural: string;
  addLabel: string;
  addHref: string;
  arnPlaceholder: string;
}

interface ProviderListFieldProps extends CredentialProviderFieldProps {
  texts: ProviderTexts;
  query: {
    data?: { name: string; arn: string }[];
    isPending: boolean;
    isFetching: boolean;
    isError: boolean;
    refetch: () => Promise<unknown>;
  };
}

function providerName(arn: string): string {
  return arn.split('/').at(-1) ?? arn;
}

function ProviderListField({
  value,
  onChange,
  errorText,
  noneLabel,
  texts,
  query,
}: ProviderListFieldProps) {
  const [isEntering, setIsEntering] = useState(false);
  const providers = (query.data ?? []).map(({ name, arn }) => ({
    value: arn,
    label: name,
    description: arn,
  }));
  const none = noneLabel ? [{ value: '', label: noneLabel }] : [];
  const listed = providers.find((option) => option.value === value);
  // A stored one stays shown when it is gone or not loaded yet
  const chosen = value ? (listed ?? { value, label: providerName(value) }) : (none[0] ?? null);
  const isGone = Boolean(query.data && value && !listed && !isEntering);

  return (
    <SpaceBetween size="l">
      <FormField
        label={texts.label}
        errorText={isEntering ? undefined : errorText}
        constraintText={isGone && `The list of ${texts.plural} doesn't have ${value}.`}
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="refresh"
              formAction="none"
              ariaLabel={`Refresh ${texts.plural}`}
              loading={query.isFetching}
              onClick={() => void query.refetch()}
            />
            <Button href={texts.addHref} target="_blank" iconName="external" iconAlign="right">
              {texts.addLabel}
            </Button>
          </SpaceBetween>
        }
      >
        <Select
          placeholder={`Choose from the ${texts.plural}`}
          selectedOption={isEntering ? ENTER_ARN : chosen}
          options={[...none, ...providers, ENTER_ARN]}
          filteringType="auto"
          statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
          loadingText={`Loading ${texts.plural}`}
          errorText={`The ${texts.plural} could not be loaded.`}
          onChange={({ detail }) => {
            const isArn = detail.selectedOption.value === ENTER_ARN.value;
            setIsEntering(isArn);
            if (!isArn) onChange(detail.selectedOption.value ?? '');
          }}
        />
      </FormField>
      {isEntering && (
        <FormField label={`${texts.label} ARN`} errorText={errorText}>
          <Input
            value={value}
            placeholder={texts.arnPlaceholder}
            invalid={Boolean(errorText)}
            onChange={({ detail }) => onChange(detail.value)}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

const OAUTH_TEXTS: ProviderTexts = {
  label: 'OAuth credential provider',
  plural: 'OAuth clients',
  addLabel: 'Add OAuth client',
  addHref: identityMemoryPaths.addOAuthClient,
  arnPlaceholder:
    'arn:aws:bedrock-agentcore:us-east-1:<account>:token-vault/default/oauth2credentialprovider/<name>',
};

const API_KEY_TEXTS: ProviderTexts = {
  label: 'API key credential provider',
  plural: 'API keys',
  addLabel: 'Add API key',
  addHref: identityPaths.addApiKey,
  arnPlaceholder:
    'arn:aws:bedrock-agentcore:us-east-1:<account>:token-vault/default/apikeycredentialprovider/<name>',
};

/** Built without a capture: an OAuth client of Outbound Auth, or the ARN of another one. */
export function OAuthProviderField(props: CredentialProviderFieldProps) {
  return <ProviderListField {...props} texts={OAUTH_TEXTS} query={useOAuthClients()} />;
}

/** The same for the API keys of Outbound Auth. */
export function ApiKeyProviderField(props: CredentialProviderFieldProps) {
  return <ProviderListField {...props} texts={API_KEY_TEXTS} query={useApiKeys()} />;
}
