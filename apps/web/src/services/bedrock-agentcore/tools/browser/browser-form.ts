import { isS3Uri } from '../../../../components/s3-location';
import {
  newRoleUriError,
  serviceRoleError,
  type ServiceRoleChoice,
} from '../../components/service-role';

export const TOOL_NAME_CONSTRAINT =
  'Start with a letter. Use up to 48 letters, numbers and underscores (_).';
export const BROWSER_DESCRIPTION_CONSTRAINT = 'The description can have up to 4,096 characters.';

const TOOL_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const MAX_DESCRIPTION_LENGTH = 4096;
// A recording needs a prefix after the bucket: the emulator refuses an empty one
const PREFIX_AFTER_BUCKET = /^s3:\/\/[^/]+\/.+$/;

export interface BrowserFormValues {
  name: string;
  description: string;
  recordingEnabled: boolean;
  recordingS3Uri: string;
  role: ServiceRoleChoice;
}

export interface BrowserFormErrors {
  name: string | null;
  description: string | null;
  recordingS3Uri: string | null;
  role: string | null;
}

export function toolNameError(name: string): string | null {
  if (!name) return 'Enter a name.';
  if (!TOOL_NAME_PATTERN.test(name)) return TOOL_NAME_CONSTRAINT;
  return null;
}

export function descriptionError(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH ? BROWSER_DESCRIPTION_CONSTRAINT : null;
}

function recordingError(values: BrowserFormValues): string | null {
  if (!values.recordingEnabled) return null;
  if (!isS3Uri(values.recordingS3Uri) || !PREFIX_AFTER_BUCKET.test(values.recordingS3Uri)) {
    return 'Enter an S3 URI with a prefix, such as s3://bucket/recordings/.';
  }
  return newRoleUriError(values.role, values.recordingS3Uri);
}

export function validateBrowserForm(values: BrowserFormValues): BrowserFormErrors {
  return {
    name: toolNameError(values.name),
    description: descriptionError(values.description),
    recordingS3Uri: recordingError(values),
    role: values.recordingEnabled ? serviceRoleError(values.role) : null,
  };
}
