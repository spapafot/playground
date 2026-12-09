import type { DeploymentSource } from './deployments-types';

/** The three manual deployment methods, as the radio values of the console's cards. */
export type DeployMethod = 'upload' | 's3' | 'url';

export interface DeploymentSourceFormValue {
  method: DeployMethod;
  file: File | null;
  s3Uri: string;
  resourceUrl: string;
}

export const EMPTY_SOURCE_FORM: DeploymentSourceFormValue = {
  method: 'upload',
  file: null,
  s3Uri: '',
  resourceUrl: '',
};

/** The API refuses a larger zip (413). */
export const MAX_ZIP_BYTES = 64 * 1024 * 1024;
const ZIP_EXTENSION = /\.zip$/i;
const S3_LOCATION = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;
const HTTP_URL = /^https?:\/\//i;

/** Whether the chosen method has something to deploy: enables "Save and deploy". */
export function hasSource(value: DeploymentSourceFormValue): boolean {
  switch (value.method) {
    case 'upload':
      return value.file !== null;
    case 's3':
      return value.s3Uri.trim() !== '';
    case 'url':
      return value.resourceUrl.trim() !== '';
  }
}

/** Why a picked file cannot be deployed, or null. */
export function zipFileProblem(file: File): string | null {
  if (!ZIP_EXTENSION.test(file.name)) {
    return 'Choose a .zip file.';
  }
  if (file.size === 0) {
    return 'The zip file is empty.';
  }
  return file.size > MAX_ZIP_BYTES ? 'The zip file is larger than 64 MiB.' : null;
}

function isHttpUrl(value: string): boolean {
  if (!HTTP_URL.test(value)) {
    return false;
  }
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/** Why the form cannot be deployed yet, or null when sourceFromForm will succeed. */
export function sourceProblem(value: DeploymentSourceFormValue): string | null {
  switch (value.method) {
    case 'upload':
      return value.file ? zipFileProblem(value.file) : 'Choose a .zip file.';
    case 's3':
      return S3_LOCATION.test(value.s3Uri.trim())
        ? null
        : 'Enter an S3 location such as s3://<bucket>/<prefix>/ or s3://<bucket>/<file>.zip.';
    case 'url':
      return isHttpUrl(value.resourceUrl.trim())
        ? null
        : 'Enter an http:// or https:// URL to a .zip file.';
  }
}

/**
 * The deployment for the form. An S3 location ending in ".zip" is one archive (ZIP); any other
 * S3 location is a prefix (BUCKET_PREFIX), and the API adds the trailing "/" the emulator needs.
 */
export function sourceFromForm(value: DeploymentSourceFormValue): DeploymentSource | null {
  if (sourceProblem(value) !== null) {
    return null;
  }
  switch (value.method) {
    case 'upload':
      return value.file ? { kind: 'zip', file: value.file } : null;
    case 's3': {
      const sourceUrl = value.s3Uri.trim();
      return {
        kind: 'url',
        sourceUrl,
        sourceUrlType: ZIP_EXTENSION.test(sourceUrl) ? 'ZIP' : 'BUCKET_PREFIX',
      };
    }
    case 'url':
      return { kind: 'url', sourceUrl: value.resourceUrl.trim(), sourceUrlType: 'ZIP' };
  }
}
