import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { InfoLink } from '../../../../components/InfoLink';
import { iamPaths } from '../../../iam/iam-paths';
import { useIdentityProviders } from '../../../iam/identity-providers/identity-providers-queries';
import { isUserPoolId } from '../../cognito-queries';
import { useUserPools } from '../../pools/pools-queries';
import type { ProviderKind, SocialProviderKind } from '../identity-pool-types';
import { useAppClientOptions } from '../identity-pools-queries';
import type { ProviderIdErrors, ProviderValues } from '../provider-form';
import { SOCIAL_PROVIDERS, sourceOf } from '../provider-sources';

interface FieldsProps {
  values: ProviderValues;
  errors: ProviderIdErrors;
  onChange: (changes: Partial<ProviderValues>) => void;
}

function RefreshButton({
  label,
  query,
  disabled = false,
}: {
  label: string;
  query: UseQueryResult<unknown, ApiError>;
  disabled?: boolean;
}) {
  return (
    <Button
      iconName="refresh"
      formAction="none"
      ariaLabel={label}
      disabled={disabled}
      loading={query.isFetching}
      onClick={() => void query.refetch()}
    />
  );
}

function UserPoolFields({ values, errors, onChange }: FieldsProps) {
  const pools = useUserPools();
  const userPoolId = values.userPoolId.trim();
  const isPoolChosen = isUserPoolId(userPoolId);
  const appClients = useAppClientOptions(userPoolId);
  const poolOptions: AutosuggestProps.Options = (pools.data ?? []).map((pool) => ({
    value: pool.id,
    label: pool.id,
    description: pool.name,
  }));
  // The list of a pool in another account cannot be read, but its client ID can still be typed
  const clientOptions: AutosuggestProps.Options = (appClients.data ?? []).map((appClient) => ({
    value: appClient.clientId,
    label: appClient.clientId,
    description: appClient.clientName,
  }));

  return (
    <SpaceBetween size="m">
      <Header
        variant="h3"
        info={<InfoLink topic="User pool details" />}
        description="Select a user pool ID and app client ID."
      >
        User pool details
      </Header>
      <FormField
        label="User pool ID"
        errorText={errors.userPoolId}
        secondaryControl={<RefreshButton label="Refresh user pools" query={pools} />}
      >
        <Autosuggest
          value={values.userPoolId}
          options={poolOptions}
          placeholder="Enter user pool ID"
          enteredTextLabel={(text) => `Use: "${text}"`}
          empty="Select user pool or type the ID of user pool in different region and account"
          statusType={pools.isPending ? 'loading' : pools.error ? 'error' : 'finished'}
          loadingText="Loading user pools"
          errorText={pools.error ? `Failed to load the user pools: ${pools.error.message}` : ''}
          recoveryText="Retry"
          finishedText="All user pools in this region and account loaded"
          onLoadItems={() => {
            if (pools.error) void pools.refetch();
          }}
          onChange={({ detail }) => onChange({ userPoolId: detail.value, clientId: '' })}
        />
      </FormField>
      <FormField
        label="App client ID"
        errorText={errors.clientId}
        secondaryControl={
          <RefreshButton label="Refresh app clients" query={appClients} disabled={!isPoolChosen} />
        }
      >
        <Autosuggest
          value={values.clientId}
          options={clientOptions}
          disabled={!isPoolChosen}
          placeholder="Enter app client ID"
          enteredTextLabel={(text) => `Use: "${text}"`}
          empty="No app clients found. Type the ID of an app client."
          statusType={appClients.isFetching ? 'loading' : 'finished'}
          loadingText="Loading app clients"
          onChange={({ detail }) => onChange({ clientId: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** Also the body of the dialog that changes the app ID of a provider. */
export function AppIdFields({
  kind,
  values,
  errors,
  secretDescription = 'Enter the consumer secret provided by Twitter.',
  secretPlaceholder = 'Enter consumer secret',
  onChange,
}: {
  kind: SocialProviderKind;
  values: Pick<ProviderValues, 'appId' | 'consumerSecret'>;
  errors: ProviderIdErrors;
  /** The dialog says that the stored secret stays when the field is empty. */
  secretDescription?: string;
  secretPlaceholder?: string;
  onChange: (changes: Partial<Pick<ProviderValues, 'appId' | 'consumerSecret'>>) => void;
}) {
  const { idLabel } = SOCIAL_PROVIDERS[kind];
  const idText = `${idLabel.charAt(0).toLowerCase()}${idLabel.slice(1)}`;
  return (
    <SpaceBetween size="m">
      <FormField
        label={idLabel}
        info={<InfoLink topic={idLabel} />}
        description={`Enter the ${idText} provided by ${sourceOf(kind).label}.`}
        errorText={errors.appId}
        stretch
      >
        <Input
          value={values.appId}
          placeholder={`Enter ${idText}`}
          onChange={({ detail }) => onChange({ appId: detail.value })}
        />
      </FormField>
      {kind === 'twitter' && (
        <FormField
          label="Consumer secret"
          description={secretDescription}
          errorText={errors.consumerSecret}
          stretch
        >
          <Input
            type="password"
            autoComplete={false}
            value={values.consumerSecret}
            placeholder={secretPlaceholder}
            onChange={({ detail }) => onChange({ consumerSecret: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function IamProviderFields({
  kind,
  values,
  errors,
  onChange,
}: FieldsProps & { kind: 'oidc' | 'saml' }) {
  const providers = useIdentityProviders();
  const typeName = kind === 'oidc' ? 'OIDC' : 'SAML';
  const options = (providers.data ?? [])
    .filter((provider) => provider.type.toLowerCase() === kind)
    .map((provider) => ({ value: provider.arn, label: provider.arn }));
  return (
    <SpaceBetween size="m">
      <Header variant="h3" info={<InfoLink topic={`${typeName} details`} />}>
        {typeName} details
      </Header>
      <FormField
        label={`${typeName} identity provider`}
        description={`Choose ${kind === 'oidc' ? 'an OIDC' : 'a SAML'} identity provider that you want your identity pool to trust.`}
        errorText={errors.arn}
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs">
            <RefreshButton label={`Refresh ${typeName} identity providers`} query={providers} />
            <Button formAction="none" href={iamPaths.addIdentityProvider} target="_blank">
              Create new provider
            </Button>
          </SpaceBetween>
        }
      >
        <Select
          selectedOption={values.arn ? { value: values.arn, label: values.arn } : null}
          options={options}
          placeholder="Select provider"
          filteringType="auto"
          statusType={providers.isPending ? 'loading' : providers.error ? 'error' : 'finished'}
          loadingText="Loading identity providers"
          errorText={
            providers.error
              ? `Failed to load the identity providers: ${providers.error.message}`
              : undefined
          }
          recoveryText="Retry"
          onLoadItems={() => {
            if (providers.error) void providers.refetch();
          }}
          empty={`No ${typeName} identity providers`}
          onChange={({ detail }) => onChange({ arn: detail.selectedOption.value ?? '' })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function DeveloperProviderFields({ values, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="m">
      <Header variant="h3" info={<InfoLink topic="Developer provider details" />}>
        Developer provider details
      </Header>
      <FormField
        label="Developer provider name"
        description="Your backend uses this name when it asks Amazon Cognito for the identity of a user. You can't change it later."
        constraintText="Developer provider names are limited to 128 characters or less. Names may only contain alphanumeric characters, and the following special characters: . _ -"
        errorText={errors.developerProviderName}
        stretch
      >
        <Input
          value={values.developerProviderName}
          placeholder="login.example.app"
          onChange={({ detail }) => onChange({ developerProviderName: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** What names the provider: a user pool with its app client, an app ID or an IAM provider. */
export function ProviderIdFields({ kind, ...props }: FieldsProps & { kind: ProviderKind }) {
  switch (kind) {
    case 'cognito':
      return <UserPoolFields {...props} />;
    case 'oidc':
    case 'saml':
      return <IamProviderFields kind={kind} {...props} />;
    case 'developer':
      return <DeveloperProviderFields {...props} />;
    default:
      return (
        <SpaceBetween size="m">
          <Header variant="h3">
            Set up {sourceOf(kind).label} federation with this identity pool
          </Header>
          <AppIdFields kind={kind} {...props} />
        </SpaceBetween>
      );
  }
}

export function RegistrationSection({ kind }: { kind: SocialProviderKind }) {
  const { label } = sourceOf(kind);
  const { registration, registrationUrl } = SOCIAL_PROVIDERS[kind];
  return (
    <Header
      variant="h3"
      info={<InfoLink topic={`Register your app with ${label}`} />}
      description={
        <>
          {registration}{' '}
          <Link external fontSize="inherit" href={registrationUrl}>
            Registration instructions
          </Link>
        </>
      }
    >
      Register your app with {label}
    </Header>
  );
}
