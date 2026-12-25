import FileInput from '@cloudscape-design/components/file-input';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useId, useState } from 'react';

import type {
  AttributeRequestMethod,
  MetadataSource,
  OidcSetupMethod,
  ProviderFormErrors,
  ProviderFormState,
} from './identity-provider-form';

const TEXTAREA_ROWS = 8;
const SPACE_SEPARATED_SCOPES = 'Separate scopes with spaces.';

interface FieldsProps {
  state: ProviderFormState;
  errors: ProviderFormErrors;
  onChange: (changes: Partial<ProviderFormState>) => void;
}

/**
 * Reads a chosen text file into the field next to it. Both controls stand in one FormField, which
 * gives its ID and label to every control in it, so the file input gets an ID of its own here.
 */
function useTextFile(onText: (text: string) => void) {
  const controlId = useId();
  const [files, setFiles] = useState<File[]>([]);
  async function choose(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (file) onText(await file.text());
  }
  return { controlId, files, choose };
}

function ClientIdField({ state, errors, onChange, label }: FieldsProps & { label: string }) {
  return (
    <FormField label={label} errorText={errors.clientId}>
      <Input
        value={state.clientId}
        invalid={Boolean(errors.clientId)}
        onChange={({ detail }) => onChange({ clientId: detail.value })}
      />
    </FormField>
  );
}

function ClientSecretField({ state, errors, onChange }: FieldsProps) {
  return (
    <FormField
      label="Client secret"
      description={
        state.hasStoredSecret
          ? 'Leave this field empty to keep the current client secret.'
          : undefined
      }
      errorText={errors.clientSecret}
    >
      <Input
        type="password"
        value={state.clientSecret}
        invalid={Boolean(errors.clientSecret)}
        onChange={({ detail }) => onChange({ clientSecret: detail.value })}
      />
    </FormField>
  );
}

function ScopesField({ state, errors, onChange }: FieldsProps) {
  const constraint =
    state.providerType === 'Facebook' ? 'Separate scopes with commas.' : SPACE_SEPARATED_SCOPES;
  return (
    <FormField
      label="Authorized scopes"
      description="The scopes Cognito requests from the provider when a user signs in."
      constraintText={constraint}
      errorText={errors.authorizeScopes}
    >
      <Input
        value={state.authorizeScopes}
        invalid={Boolean(errors.authorizeScopes)}
        onChange={({ detail }) => onChange({ authorizeScopes: detail.value })}
      />
    </FormField>
  );
}

/** Google, Facebook and Login with Amazon. */
export function SocialProviderFields(props: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <ClientIdField {...props} label="Client ID" />
      <ClientSecretField {...props} />
      <ScopesField {...props} />
    </SpaceBetween>
  );
}

export function AppleProviderFields(props: FieldsProps) {
  const { state, errors, onChange } = props;
  const privateKeyFile = useTextFile((privateKey) => onChange({ privateKey }));
  return (
    <SpaceBetween size="l">
      <ClientIdField {...props} label="Services ID" />
      <FormField label="Team ID" errorText={errors.teamId}>
        <Input
          value={state.teamId}
          invalid={Boolean(errors.teamId)}
          onChange={({ detail }) => onChange({ teamId: detail.value })}
        />
      </FormField>
      <FormField label="Key ID" errorText={errors.keyId}>
        <Input
          value={state.keyId}
          invalid={Boolean(errors.keyId)}
          onChange={({ detail }) => onChange({ keyId: detail.value })}
        />
      </FormField>
      <FormField
        label="Private key"
        description={
          'Choose the .p8 key file from Apple, or paste its contents.' +
          (state.hasStoredSecret ? ' Leave the field empty to keep the current private key.' : '')
        }
        errorText={errors.privateKey}
      >
        <SpaceBetween size="xs">
          <FileInput
            controlId={privateKeyFile.controlId}
            value={privateKeyFile.files}
            accept=".p8,.pem,.txt"
            ariaLabel="Choose a private key file"
            ariaLabelledby=""
            onChange={({ detail }) => void privateKeyFile.choose(detail.value)}
          >
            Choose file
          </FileInput>
          <Textarea
            value={state.privateKey}
            rows={TEXTAREA_ROWS}
            spellcheck={false}
            invalid={Boolean(errors.privateKey)}
            placeholder="-----BEGIN PRIVATE KEY-----"
            onChange={({ detail }) => onChange({ privateKey: detail.value })}
          />
        </SpaceBetween>
      </FormField>
      <ScopesField {...props} />
    </SpaceBetween>
  );
}

const SETUP_METHOD_ITEMS: { value: OidcSetupMethod; label: string; description: string }[] = [
  {
    value: 'issuer',
    label: 'Auto fill through issuer URL',
    description: "Cognito reads the endpoints from the issuer's OpenID configuration.",
  },
  {
    value: 'manual',
    label: 'Manual input',
    description: 'Enter the authorization, token, UserInfo and jwks_uri endpoints yourself.',
  },
];

function UrlField({
  label,
  value,
  error,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  error: string | undefined;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label} errorText={error}>
      <Input
        type="url"
        value={value}
        placeholder={placeholder}
        invalid={Boolean(error)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

/** The client and endpoint settings of an OpenID Connect provider. */
export function OidcProviderFields(props: FieldsProps & { isEdit: boolean }) {
  const { state, errors, onChange, isEdit } = props;
  return (
    <SpaceBetween size="l">
      <ClientIdField {...props} label="Client ID" />
      <ClientSecretField {...props} />
      <ScopesField {...props} />
      <FormField
        label="Attribute request method"
        description="How Cognito calls the UserInfo endpoint to read the user's attributes."
      >
        <RadioGroup
          value={state.attributesRequestMethod}
          items={[
            { value: 'GET', label: 'GET' },
            { value: 'POST', label: 'POST' },
          ]}
          onChange={({ detail }) =>
            onChange({ attributesRequestMethod: detail.value as AttributeRequestMethod })
          }
        />
      </FormField>
      <FormField
        label="Setup method"
        description={
          isEdit && state.setupMethod === 'issuer'
            ? 'The emulator looks the endpoints up from the issuer URL when these settings ' +
              'change, so the issuer must be reachable from the emulator. Otherwise use Manual input.'
            : undefined
        }
      >
        <RadioGroup
          value={state.setupMethod}
          items={SETUP_METHOD_ITEMS}
          onChange={({ detail }) => onChange({ setupMethod: detail.value as OidcSetupMethod })}
        />
      </FormField>
      <UrlField
        label="Issuer URL"
        value={state.issuerUrl}
        error={errors.issuerUrl}
        placeholder="https://example.com"
        onChange={(issuerUrl) => onChange({ issuerUrl })}
      />
      {state.setupMethod === 'manual' && (
        <SpaceBetween size="l">
          <UrlField
            label="Authorization endpoint"
            value={state.authorizeUrl}
            error={errors.authorizeUrl}
            placeholder="https://example.com/oauth2/authorize"
            onChange={(authorizeUrl) => onChange({ authorizeUrl })}
          />
          <UrlField
            label="Token endpoint"
            value={state.tokenUrl}
            error={errors.tokenUrl}
            placeholder="https://example.com/oauth2/token"
            onChange={(tokenUrl) => onChange({ tokenUrl })}
          />
          <UrlField
            label="UserInfo endpoint"
            value={state.attributesUrl}
            error={errors.attributesUrl}
            placeholder="https://example.com/userinfo"
            onChange={(attributesUrl) => onChange({ attributesUrl })}
          />
          <UrlField
            label="Jwks_uri endpoint"
            value={state.jwksUri}
            error={errors.jwksUri}
            placeholder="https://example.com/.well-known/jwks.json"
            onChange={(jwksUri) => onChange({ jwksUri })}
          />
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

const METADATA_SOURCE_ITEMS: { value: MetadataSource; label: string }[] = [
  { value: 'file', label: 'Upload metadata document' },
  { value: 'url', label: 'Enter metadata document endpoint URL' },
];

/** The metadata document of a SAML provider, from a file, pasted text or a URL. */
export function SamlProviderFields({ state, errors, onChange }: FieldsProps) {
  const metadataFile = useTextFile((text) => onChange({ metadataFile: text }));
  return (
    <SpaceBetween size="l">
      <FormField
        label="Metadata document source"
        description="The SAML metadata document describes the provider's sign-in endpoints and signing certificate."
      >
        <RadioGroup
          value={state.metadataSource}
          items={METADATA_SOURCE_ITEMS}
          onChange={({ detail }) => onChange({ metadataSource: detail.value as MetadataSource })}
        />
      </FormField>
      {state.metadataSource === 'file' ? (
        <FormField
          label="Metadata document"
          description="Choose the XML metadata file from your provider, or paste its contents."
          errorText={errors.metadataFile}
        >
          <SpaceBetween size="xs">
            <FileInput
              controlId={metadataFile.controlId}
              value={metadataFile.files}
              accept=".xml,text/xml,application/xml"
              ariaLabel="Choose a metadata document"
              ariaLabelledby=""
              onChange={({ detail }) => void metadataFile.choose(detail.value)}
            >
              Choose file
            </FileInput>
            <Textarea
              value={state.metadataFile}
              rows={TEXTAREA_ROWS}
              spellcheck={false}
              invalid={Boolean(errors.metadataFile)}
              placeholder="<md:EntityDescriptor ...>"
              onChange={({ detail }) => onChange({ metadataFile: detail.value })}
            />
          </SpaceBetween>
        </FormField>
      ) : (
        <UrlField
          label="Metadata document endpoint URL"
          value={state.metadataUrl}
          error={errors.metadataUrl}
          placeholder="https://example.com/saml/metadata"
          onChange={(metadataUrl) => onChange({ metadataUrl })}
        />
      )}
    </SpaceBetween>
  );
}
