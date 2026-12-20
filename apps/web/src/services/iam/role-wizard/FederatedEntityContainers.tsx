import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { iamPaths } from '../iam-paths';
import {
  useIdentityProvider,
  useIdentityProviders,
} from '../identity-providers/identity-providers-queries';
import {
  BUILT_IN_WEB_IDENTITY_PROVIDERS,
  SAML_ATTRIBUTES,
  toOidcWebIdentityProvider,
  type RoleWizardValues,
  type SamlAccess,
  type TrustedEntityErrors,
} from './role-wizard-model';

interface ContainerProps {
  values: RoleWizardValues;
  errors: TrustedEntityErrors;
  onChange: (changes: Partial<RoleWizardValues>) => void;
}

function OidcAudienceField({ values, errors, onChange }: ContainerProps) {
  const { data: provider, isPending } = useIdentityProvider(
    values.webIdentityProvider?.value ?? '',
  );
  const audiences = provider?.type === 'OIDC' ? provider.audiences : [];
  const selected = audiences.includes(values.webIdentityAudience)
    ? { value: values.webIdentityAudience, label: values.webIdentityAudience }
    : null;
  return (
    <FormField label="Audience" errorText={errors.webIdentityAudience}>
      <Select
        ariaLabel="Audience"
        selectedOption={selected}
        statusType={isPending ? 'loading' : 'finished'}
        loadingText="Loading audiences"
        placeholder="Choose an audience"
        options={audiences.map((audience) => ({ value: audience, label: audience }))}
        onChange={({ detail }) =>
          onChange({ webIdentityAudience: detail.selectedOption.value ?? '' })
        }
      />
    </FormField>
  );
}

/** Built without a capture. */
export function WebIdentityContainer({ values, errors, onChange }: ContainerProps) {
  const { data: providers = [], isPending } = useIdentityProviders();
  const oidcProviders = providers
    .filter((provider) => provider.type === 'OIDC')
    .map((provider) => toOidcWebIdentityProvider(provider.arn, provider.name));
  const choices = [...BUILT_IN_WEB_IDENTITY_PROVIDERS, ...oidcProviders];
  const options: SelectProps.Options = [
    {
      label: 'Built-in providers',
      options: BUILT_IN_WEB_IDENTITY_PROVIDERS.map(({ value, label }) => ({ value, label })),
    },
    ...(oidcProviders.length > 0
      ? [
          {
            label: 'OpenID Connect providers in this account',
            options: oidcProviders.map(({ value, label }) => ({ value, label })),
          },
        ]
      : []),
  ];
  const provider = values.webIdentityProvider;
  const isOidc = provider !== null && provider.value.startsWith('arn:');

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Allows users federated by the specified external web identity provider to assume this role to perform actions in this account."
        >
          Web identity
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Identity provider"
          errorText={errors.webIdentityProvider}
          secondaryControl={
            <RouterLink href={iamPaths.addIdentityProvider}>Add an identity provider</RouterLink>
          }
        >
          <Select
            ariaLabel="Identity provider"
            selectedOption={provider ? { value: provider.value, label: provider.label } : null}
            statusType={isPending ? 'loading' : 'finished'}
            loadingText="Loading identity providers"
            placeholder="Choose an identity provider"
            options={options}
            onChange={({ detail }) =>
              onChange({
                webIdentityProvider:
                  choices.find((choice) => choice.value === detail.selectedOption.value) ?? null,
                webIdentityAudience: '',
              })
            }
          />
        </FormField>
        {provider && isOidc && (
          <OidcAudienceField values={values} errors={errors} onChange={onChange} />
        )}
        {provider && !isOidc && (
          <FormField label={provider.audienceLabel} errorText={errors.webIdentityAudience}>
            <Input
              value={values.webIdentityAudience}
              onChange={({ detail }) => onChange({ webIdentityAudience: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture. */
export function SamlContainer({ values, errors, onChange }: ContainerProps) {
  const { data: providers = [], isPending } = useIdentityProviders();
  const samlProviders = providers.filter((provider) => provider.type === 'SAML');
  const selected = samlProviders.find((provider) => provider.arn === values.samlProviderArn);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Allow users that are federated with SAML 2.0 from a corporate directory to perform actions in this account."
        >
          SAML 2.0 federation
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="SAML 2.0-based provider"
          errorText={errors.samlProviderArn}
          secondaryControl={
            <RouterLink href={iamPaths.addIdentityProvider}>Add an identity provider</RouterLink>
          }
        >
          <Select
            ariaLabel="SAML 2.0-based provider"
            selectedOption={selected ? { value: selected.arn, label: selected.name } : null}
            statusType={isPending ? 'loading' : 'finished'}
            loadingText="Loading SAML providers"
            placeholder="Choose a SAML 2.0 provider"
            empty="No SAML providers in this account"
            options={samlProviders.map((provider) => ({
              value: provider.arn,
              label: provider.name,
            }))}
            onChange={({ detail }) =>
              onChange({ samlProviderArn: detail.selectedOption.value ?? null })
            }
          />
        </FormField>
        <FormField label="Access to AWS">
          <RadioGroup
            ariaLabel="Access to AWS"
            value={values.samlAccess}
            onChange={({ detail }) => onChange({ samlAccess: detail.value as SamlAccess })}
            items={[
              { value: 'programmatic', label: 'Allow programmatic access only' },
              {
                value: 'console',
                label: 'Allow programmatic and AWS Management Console access',
              },
            ]}
          />
        </FormField>
        {values.samlAccess === 'programmatic' && (
          <SpaceBetween direction="horizontal" size="s">
            <FormField label="Attribute">
              <Select
                ariaLabel="Attribute"
                selectedOption={{ value: values.samlAttribute, label: values.samlAttribute }}
                options={SAML_ATTRIBUTES.map((attribute) => ({
                  value: attribute,
                  label: attribute,
                }))}
                onChange={({ detail }) =>
                  onChange({ samlAttribute: detail.selectedOption.value ?? 'SAML:aud' })
                }
              />
            </FormField>
            <FormField label="Value" errorText={errors.samlAttributeValue}>
              <Input
                value={values.samlAttributeValue}
                onChange={({ detail }) => onChange({ samlAttributeValue: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}
