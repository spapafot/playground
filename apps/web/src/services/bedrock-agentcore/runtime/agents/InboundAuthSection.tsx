import Alert from '@cloudscape-design/components/alert';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../../components/InfoLink';
import { type AuthorizerInput, formatAdvertisedScopes } from '../../components/jwt-authorizer';
import { KindEntries } from '../../components/KindEntries';
import { useSectionState } from '../../components/use-section-state';
import { SERVER_PROTOCOL_OPTIONS } from '../runtime-format';
import type { ServerProtocol } from '../runtime-types';
import './agent-form.css';
import {
  type AgentFormErrors,
  type AgentFormValues,
  hasErrors,
  runsOnInstances,
} from './agent-form';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import type { InboundAuthErrors, InboundAuthValues } from './inbound-auth';
import { addressForProtocol, MAX_ALLOWED_PORTS, NEW_PORT, type PortKind } from './server-ports';
import { TokenLimitFields } from './TokenLimitFields';

const AUTH_TYPES: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'AWS_IAM',
    label: 'Use IAM permissions',
    description: 'This will use the IAM username that you used to sign-in to AWS console.',
  },
  {
    value: 'CUSTOM_JWT',
    label: 'Use JSON Web Tokens (JWT)',
    description:
      'Configure JWT (like an OAuth token) as the Inbound Auth to validate incoming token signatures and scopes.',
  },
];

interface FieldsProps {
  values: AgentFormValues;
  /** Shown once the form was submitted. */
  errors: AgentFormErrors | null;
  onChange: (changes: Partial<AgentFormValues>) => void;
}

const PROVIDER_TILES = [
  {
    value: 'QUICK_CREATE',
    label: 'Quick create configurations with Cognito (recommended)',
    description:
      'We will create Inbound Auth configurations on your behalf with Cognito as the Identity provider.',
  },
  {
    value: 'EXISTING',
    label: 'Use existing Identity provider configurations',
    description:
      'Bring existing Inbound Auth configurations from any Identity provider to enable OAuth 2.0.',
  },
];

/** Where the identity provider comes from. An agent that is there already keeps its own. */
function ProviderChoice({
  isQuickCreate,
  onChange,
}: {
  isQuickCreate: boolean;
  onChange: (isQuickCreate: boolean) => void;
}) {
  return (
    <SpaceBetween size="l">
      <FormField label="JWT schema configuration">
        <Tiles
          ariaLabel="JWT schema configuration"
          columns={2}
          value={isQuickCreate ? 'QUICK_CREATE' : 'EXISTING'}
          items={PROVIDER_TILES}
          onChange={({ detail }) => onChange(detail.value === 'QUICK_CREATE')}
        />
      </FormField>
      {isQuickCreate && (
        <Alert type="info">
          Saving creates a user pool in the emulator, with an app client for another program that
          calls the agent. Only this client is allowed. When the agent cannot be created, the user
          pool is deleted again.
        </Alert>
      )}
    </SpaceBetween>
  );
}

function TokenFields({
  values,
  errors,
  onChange,
}: {
  values: InboundAuthValues;
  errors: InboundAuthErrors | null;
  onChange: (changes: Partial<InboundAuthValues>) => void;
}) {
  const advertisedScopes = formatAdvertisedScopes(values.advertisedScopeMapping);
  return (
    <SpaceBetween size="l">
      <FormField
        label="Discovery URL"
        info={<InfoLink topic="Discovery URL" />}
        description="Enter the Discovery URL from your identity provider (e.g. Okta, Cognito, etc.), typically found in that provider's documentation. This allows your runtime to fetch login, downstream resource token, and verification settings."
        errorText={errors?.discoveryUrl}
      >
        <Input
          value={values.discoveryUrl}
          placeholder="E.g. https://cognito-idp.us-east-1.amazonaws.com/us-east-1_EXAMPLE/.well-known/openid-configuration"
          invalid={Boolean(errors?.discoveryUrl)}
          onChange={({ detail }) => onChange({ discoveryUrl: detail.value })}
        />
      </FormField>
      <Alert type="info">Specify at least one of the JWT additional configurations below.</Alert>
      <TokenLimitFields values={values} errors={errors} onChange={onChange} />
      {advertisedScopes !== '' && (
        <Alert type="info">
          Clients see other names for these scopes: {advertisedScopes}. This form cannot change
          them, and saving keeps them.
        </Alert>
      )}
    </SpaceBetween>
  );
}

const PORT_KIND_LABELS: Record<PortKind, string> = { PORT: 'Port', RANGE: 'Port range' };

/** What callers can reach, as rows of a port or a range. */
function AllowedPorts({ values, errors, onChange }: FieldsProps) {
  return (
    <KindEntries
      entries={values.allowedPorts}
      onChange={(allowedPorts) => onChange({ allowedPorts })}
      kindLabels={PORT_KIND_LABELS}
      newEntry={NEW_PORT}
      noun="port"
      maxEntries={MAX_ALLOWED_PORTS}
      remainingText={(remaining) => `You can add up to ${remaining} more ports or port ranges.`}
      canBeEmpty
      errorText={errors?.allowedPorts}
    >
      {({ kind, text }, index, onText) => (
        <Input
          ariaLabel={`Port value ${index + 1}`}
          value={text}
          placeholder={kind === 'PORT' ? 'Enter port value' : 'E.g. 9000-9010'}
          onChange={({ detail }) => onText(detail.value)}
        />
      )}
    </KindEntries>
  );
}

function PortFields({ values, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <Header
        variant="h3"
        info={<InfoLink topic="Port configuration" />}
        description="Configure how AgentCore reaches your agent and optionally which ports are accessible for other applications."
      >
        Port configuration - <i>new</i>
      </Header>
      <FormField
        label="Port"
        description="Specify the entry point on your agent's server where AgentCore invokes your agent. Override if your server uses a different port than the protocol default."
        constraintText="Enter a value between 8000 and 12000."
        errorText={errors?.serverPort}
      >
        <Input
          value={values.serverPort}
          inputMode="numeric"
          invalid={Boolean(errors?.serverPort)}
          onChange={({ detail }) => onChange({ serverPort: detail.value })}
        />
      </FormField>
      <FormField
        label="Path"
        description="Specify the HTTP path within the port when AgentCore invokes your agent. Override if your server uses a different endpoint path than the protocol default. The emulator keeps the path, but calls every agent at /invocations."
        errorText={errors?.serverPath}
      >
        <div className="agent-server-path">
          <span className="agent-server-path__slash">/</span>
          <div className="agent-server-path__input">
            <Input
              ariaLabel="Path"
              value={values.serverPath}
              invalid={Boolean(errors?.serverPath)}
              onChange={({ detail }) => onChange({ serverPath: detail.value })}
            />
          </div>
        </div>
      </FormField>
      <Toggle
        checked={values.hasRemoteAccess}
        description="When enabled, AgentCore generates a URL that makes all paths on your port accessible to authenticated callers. You can also define additional ports for applications your agent runs. The emulator keeps the ports, but makes no URL."
        onChange={({ detail }) =>
          onChange({
            hasRemoteAccess: detail.checked,
            ...(values.allowedPorts.length === 0
              ? { allowedPorts: [{ kind: 'PORT', text: values.serverPort }] }
              : {}),
          })
        }
      >
        Enable remote access
      </Toggle>
      {values.hasRemoteAccess && (
        <div className="agent-allowed-ports">
          <AllowedPorts values={values} errors={errors} onChange={onChange} />
        </div>
      )}
    </SpaceBetween>
  );
}

/** "Inbound Auth": the protocol, who may call the agent, and the port that is called. */
export function InboundAuthSection({
  values,
  errors,
  onChange,
  offersQuickCreate,
}: FieldsProps & { offersQuickCreate: boolean }) {
  const { authorizer, serverProtocol } = values;
  const hasTokens = authorizer.type === 'CUSTOM_JWT';
  const hasPortError = hasErrors([errors?.serverPort, errors?.serverPath, errors?.allowedPorts]);
  const [showsPorts, setShowsPorts] = useSectionState({
    startsOpen: false,
    hasError: hasPortError,
  });

  function changeProtocol(protocol: ServerProtocol): void {
    onChange({
      serverProtocol: protocol,
      ...addressForProtocol(values, serverProtocol, protocol),
    });
  }

  function changeAuthorizer(changes: Partial<InboundAuthValues>): void {
    onChange({ authorizer: { ...authorizer, ...changes } });
  }

  return (
    <CollapsibleSection
      header="Inbound Auth"
      description="Inbound Identity is the gatekeeper that controls who can access this hosted resource. Selecting an IAM role uses the default AWS console role, while selecting JSON Web tokens (JWT) uses your corporate Identity Provider credentials. This capability is part of AgentCore Identity."
      hasError={hasPortError || hasErrors(errors?.authorizer)}
    >
      <SpaceBetween size="l">
        <FormField
          label="Protocol"
          description="Choose the protocol used to interact with the hosted runtime."
        >
          <RadioGroup
            value={serverProtocol}
            items={SERVER_PROTOCOL_OPTIONS.map((option) => ({ ...option }))}
            onChange={({ detail }) => changeProtocol(detail.value as ServerProtocol)}
          />
        </FormField>
        <FormField label="Inbound Auth Type">
          <RadioGroup
            value={authorizer.type}
            items={AUTH_TYPES}
            onChange={({ detail }) =>
              changeAuthorizer({ type: detail.value as AuthorizerInput['type'] })
            }
          />
        </FormField>
        {hasTokens && offersQuickCreate && (
          <ProviderChoice
            isQuickCreate={authorizer.isQuickCreate}
            onChange={(isQuickCreate) => changeAuthorizer({ isQuickCreate })}
          />
        )}
        {hasTokens && !authorizer.isQuickCreate && (
          <TokenFields
            values={authorizer}
            errors={errors?.authorizer ?? null}
            onChange={changeAuthorizer}
          />
        )}
        {!runsOnInstances(values) && (
          <ExpandableSection
            headerText="Additional configurations"
            expanded={showsPorts}
            onChange={({ detail }) => setShowsPorts(detail.expanded)}
          >
            <PortFields values={values} errors={errors} onChange={onChange} />
          </ExpandableSection>
        )}
      </SpaceBetween>
    </CollapsibleSection>
  );
}
