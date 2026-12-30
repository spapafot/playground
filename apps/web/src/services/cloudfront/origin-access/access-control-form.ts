import { errorsOfChanges, reapplyFields } from '../../../utils/edited-form';
import type { OriginAccessControlSettings } from '../cloudfront-types';
import { typedText } from '../typed-text';

const MAX_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 256;

export interface AccessControlValues {
  name: string;
  description: string;
  signsRequests: boolean;
  /** Requests of viewers that have an Authorization header keep it. */
  keepsAuthorization: boolean;
  originType: string;
  usesSigV4a: boolean;
}

export type AccessControlErrors = Partial<Record<'name' | 'description', string>>;

export const ORIGIN_TYPE_LABELS: Readonly<Record<string, string>> = {
  s3: 'S3',
  lambda: 'Lambda',
  mediastore: 'MediaStore',
  mediapackagev2: 'MediaPackage V2',
};

export const SIGNING_PROTOCOL_LABELS: Readonly<Record<string, string>> = {
  sigv4: 'SigV4',
  sigv4a: 'SigV4a',
};

/** The two whose resources the emulator has. */
export const OFFERED_ORIGIN_TYPES = ['s3', 'lambda'];

export function signingBehaviorLabel(signingBehavior: string): string {
  if (signingBehavior === 'never') return 'Do not sign requests';
  return signingBehavior === 'no-override'
    ? 'Sign requests, do not override authorization header'
    : 'Sign requests';
}

export function toAccessControlValues(
  control: OriginAccessControlSettings | undefined,
  originType = 's3',
): AccessControlValues {
  return {
    name: control?.name ?? '',
    description: control?.description ?? '',
    signsRequests: control?.signingBehavior !== 'never',
    keepsAuthorization: control?.signingBehavior === 'no-override',
    originType: control?.originType ?? originType,
    usesSigV4a: control?.signingProtocol === 'sigv4a',
  };
}

export function fromAccessControlValues(
  values: AccessControlValues,
  stored?: OriginAccessControlSettings,
): OriginAccessControlSettings {
  const signing = values.keepsAuthorization ? 'no-override' : 'always';
  return {
    name: typedText(values.name, stored?.name),
    description: values.description,
    originType: values.originType,
    signingBehavior: values.signsRequests ? signing : 'never',
    signingProtocol: values.usesSigV4a ? 'sigv4a' : 'sigv4',
  };
}

export function validateAccessControl(
  values: AccessControlValues,
  opened: AccessControlValues | undefined,
): AccessControlErrors {
  const name = values.name.trim();
  return errorsOfChanges(
    {
      ...((!name || name.length > MAX_NAME_LENGTH) && {
        name: `Enter a name with up to ${MAX_NAME_LENGTH} characters.`,
      }),
      ...(values.description.length > MAX_DESCRIPTION_LENGTH && {
        description: `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`,
      }),
    },
    values,
    opened,
  );
}

export function reapplyAccessControl(
  opened: AccessControlValues,
  current: AccessControlValues,
  reopened: AccessControlValues,
): AccessControlValues {
  return reapplyFields(opened, current, reopened, [['signsRequests', 'keepsAuthorization']]);
}
