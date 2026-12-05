import { serviceRoleError, type ServiceRoleChoice } from '../../components/service-role';
import { splitList } from '../tools-format';
import type { AuthorizerType, Gateway, GatewayAuthorizerInput } from '../tools-types';

export const GATEWAY_NAME_CONSTRAINT =
  "Use up to 48 letters, numbers and hyphens (-). Start with a letter or number and don't use two hyphens in a row.";
export const GATEWAY_DESCRIPTION_CONSTRAINT = 'The description can have up to 200 characters.';

const GATEWAY_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,48}$/;
const DISCOVERY_URL_PATTERN = /^https?:\/\/.+\/\.well-known\/openid-configuration$/;
const MAX_DESCRIPTION_LENGTH = 200;

export interface GatewayFormValues {
  name: string;
  description: string;
  authorizerType: AuthorizerType;
  discoveryUrl: string;
  /** Comma-separated. */
  allowedAudiences: string;
  allowedClients: string;
  role: ServiceRoleChoice;
}

export interface GatewayFormErrors {
  name: string | null;
  description: string | null;
  discoveryUrl: string | null;
  allowedClients: string | null;
  role: string | null;
}

export function newGatewayFormValues(roleName: string): GatewayFormValues {
  return {
    name: '',
    description: '',
    authorizerType: 'AWS_IAM',
    discoveryUrl: '',
    allowedAudiences: '',
    allowedClients: '',
    role: { mode: 'new', roleName },
  };
}

/** The current settings of a gateway, for Edit. */
export function gatewayFormValues(gateway: Gateway): GatewayFormValues {
  return {
    name: gateway.name,
    description: gateway.description ?? '',
    authorizerType: gateway.authorizerType === 'CUSTOM_JWT' ? 'CUSTOM_JWT' : 'AWS_IAM',
    discoveryUrl: gateway.jwt?.discoveryUrl ?? '',
    allowedAudiences: (gateway.jwt?.allowedAudiences ?? []).join(', '),
    allowedClients: (gateway.jwt?.allowedClients ?? []).join(', '),
    role: { mode: 'existing', roleArn: gateway.roleArn },
  };
}

export function gatewayNameError(name: string): string | null {
  if (!name) return 'Enter a gateway name.';
  if (!GATEWAY_NAME_PATTERN.test(name)) return GATEWAY_NAME_CONSTRAINT;
  return null;
}

export function gatewayDescriptionError(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH ? GATEWAY_DESCRIPTION_CONSTRAINT : null;
}

function jwtErrors(
  values: GatewayFormValues,
): Pick<GatewayFormErrors, 'discoveryUrl' | 'allowedClients'> {
  if (values.authorizerType !== 'CUSTOM_JWT') return { discoveryUrl: null, allowedClients: null };
  const hasAllowed =
    splitList(values.allowedAudiences).length > 0 || splitList(values.allowedClients).length > 0;
  return {
    discoveryUrl: DISCOVERY_URL_PATTERN.test(values.discoveryUrl)
      ? null
      : 'Enter a URL that ends in /.well-known/openid-configuration.',
    allowedClients: hasAllowed ? null : 'Enter allowed audiences, allowed clients or both.',
  };
}

export function validateGatewayForm(values: GatewayFormValues): GatewayFormErrors {
  return {
    name: gatewayNameError(values.name),
    description: gatewayDescriptionError(values.description),
    ...jwtErrors(values),
    role: serviceRoleError(values.role),
  };
}

export function toAuthorizer(values: GatewayFormValues): GatewayAuthorizerInput {
  if (values.authorizerType === 'AWS_IAM') return { type: 'AWS_IAM' };
  return {
    type: 'CUSTOM_JWT',
    discoveryUrl: values.discoveryUrl,
    allowedAudiences: splitList(values.allowedAudiences),
    allowedClients: splitList(values.allowedClients),
  };
}
