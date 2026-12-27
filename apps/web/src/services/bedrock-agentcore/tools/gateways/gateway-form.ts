import { changedFields } from '../../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../../utils/edited-form';
import {
  type AuthorizerInput,
  describeAuthorizer,
  JWT_FIELDS,
  type JwtFormErrors,
  type JwtFormValues,
  jwtFormValues,
  NO_JWT_ERRORS,
  toJwtAuthorizerInput,
  validateJwt,
} from '../../components/jwt-authorizer';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
} from '../../components/service-role';
import { editsOf, storedStates } from '../../components/stored-values';
import type { Gateway, UpdateGatewayInput } from '../tools-types';

export const GATEWAY_NAME_CONSTRAINT =
  "Use up to 48 letters, numbers and hyphens (-). Start with a letter or number and don't use two hyphens in a row.";
export const GATEWAY_DESCRIPTION_CONSTRAINT = 'The description can have up to 200 characters.';

const GATEWAY_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,48}$/;
const MAX_DESCRIPTION_LENGTH = 200;

export interface GatewayFormValues extends JwtFormValues {
  name: string;
  description: string;
  /** AWS_IAM, CUSTOM_JWT, or the other type of a stored gateway. */
  authorizerType: string;
  role: ServiceRoleChoice;
}

export interface GatewayFormErrors extends JwtFormErrors {
  name: string | null;
  description: string | null;
  role: string | null;
}

export function newGatewayFormValues(roleName: string): GatewayFormValues {
  return {
    name: '',
    description: '',
    authorizerType: 'AWS_IAM',
    ...jwtFormValues(null),
    role: { mode: 'new', roleName },
  };
}

/** The current settings of a gateway, for Edit. */
export function gatewayFormValues(gateway: Gateway): GatewayFormValues {
  return {
    name: gateway.name,
    description: gateway.description ?? '',
    authorizerType: gateway.authorizerType ?? 'AWS_IAM',
    ...jwtFormValues(gateway.jwt),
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

export function validateGatewayForm(values: GatewayFormValues): GatewayFormErrors {
  return {
    name: gatewayNameError(values.name),
    description: gatewayDescriptionError(values.description),
    ...(values.authorizerType === 'CUSTOM_JWT' ? validateJwt(values) : NO_JWT_ERRORS),
    role: serviceRoleError(values.role),
  };
}

export function toAuthorizer(values: GatewayFormValues): AuthorizerInput {
  return values.authorizerType === 'CUSTOM_JWT'
    ? { type: 'CUSTOM_JWT', ...toJwtAuthorizerInput(values) }
    : { type: 'AWS_IAM' };
}

/** Null when it is the stored one, or a type that a form can keep but not choose. */
function changedAuthorizer(
  opened: GatewayFormValues,
  values: GatewayFormValues,
): AuthorizerInput | null {
  const { authorizerType } = values;
  if (authorizerType !== 'AWS_IAM' && authorizerType !== 'CUSTOM_JWT') return null;
  const authorizer = toAuthorizer(values);
  const isStored =
    authorizerType === opened.authorizerType &&
    Object.keys(changedFields({ ...toAuthorizer(opened) }, { ...authorizer })).length === 0;
  return isStored ? null : authorizer;
}

/** What the user changed since the form was opened with `opened`. */
export interface GatewayChanges {
  description?: string;
  role?: ServiceRoleChoice;
  authorizer?: AuthorizerInput;
}

export function gatewayChanges(opened: Gateway, values: GatewayFormValues): GatewayChanges {
  const openedValues = gatewayFormValues(opened);
  const { description, role } = changedFields(openedValues, values);
  const authorizer = changedAuthorizer(openedValues, values);
  return {
    ...(description === undefined ? {} : { description }),
    ...(role === undefined ? {} : { role }),
    ...(authorizer ? { authorizer } : {}),
  };
}

/** A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing. */
export function validateGatewayChanges(
  values: GatewayFormValues,
  firstOpened: GatewayFormValues,
  opened: GatewayFormValues,
): GatewayFormErrors {
  const stored = storedStates(firstOpened, opened);
  const hasEdited = editsOf(values, stored);
  const hasNewJwt = stored.every(
    (state) => changedAuthorizer(state, values)?.type === 'CUSTOM_JWT',
  );
  return {
    name: null,
    description: hasEdited('description') ? gatewayDescriptionError(values.description) : null,
    ...(hasNewJwt ? validateJwt(values) : NO_JWT_ERRORS),
    role: hasEdited('role') ? serviceRoleError(values.role) : null,
  };
}

/** The values of a form whose gateway was changed elsewhere, with what the user changed. */
export function reapplyGatewayEdits(
  opened: GatewayFormValues,
  current: GatewayFormValues,
  reopened: GatewayFormValues,
): GatewayFormValues {
  return reapplyFields(opened, current, reopened, [['authorizerType', ...JWT_FIELDS]]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeGateway(values: GatewayFormValues): FieldTexts {
  return {
    Description: values.description,
    ...describeAuthorizer(values.authorizerType, values),
    'Service role': describeServiceRole(values.role),
  };
}

/** The changes with the authorization that the form was opened with, but without the role. */
export function toGatewaySettings(
  opened: Gateway,
  { description, authorizer }: GatewayChanges,
): Omit<UpdateGatewayInput, 'roleArn'> {
  return {
    description,
    ...(authorizer
      ? { authorizer, loaded: { authorizerType: opened.authorizerType, jwt: opened.jwt } }
      : {}),
  };
}
