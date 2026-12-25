import type { PasswordHashingAlgorithm } from '../users-groups-types';

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
const MAX_JOB_NAME_LENGTH = 128;
const MAX_ROLE_NAME_LENGTH = 64;
const JOB_NAME_PATTERN = /^[\w\s+=,.@-]+$/;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]+$/;
const RANDOM_SUFFIX_LENGTH = 6;
const RANDOM_RADIX = 36;

export const HASHING_ALGORITHMS: { value: PasswordHashingAlgorithm; label: string }[] = [
  { value: 'ARGON2ID', label: 'Argon2id' },
  { value: 'BCRYPT', label: 'bcrypt' },
  { value: 'PBKDF2_SHA256', label: 'PBKDF2 with SHA-256' },
  { value: 'SCRYPT', label: 'scrypt' },
];
export const DEFAULT_HASHING_ALGORITHM: PasswordHashingAlgorithm = 'BCRYPT';
const PASSWORD_HASH_COLUMN = 'password_hash';

export type RoleChoice = 'create' | 'existing';

export interface ImportJobForm {
  jobName: string;
  roleChoice: RoleChoice;
  newRoleName: string;
  existingRoleArn: string;
  hasPasswordHashes: boolean;
  hashingAlgorithm: PasswordHashingAlgorithm;
  file: File | null;
  /** The file's text once it has been read. */
  csv: string | null;
}

export type ImportJobField = 'jobName' | 'newRoleName' | 'existingRoleArn' | 'file';
export type ImportJobErrors = Partial<Record<ImportJobField, string>>;

export function defaultRoleName(): string {
  const suffix = Math.random()
    .toString(RANDOM_RADIX)
    .slice(2, 2 + RANDOM_SUFFIX_LENGTH);
  return `CognitoUserImport-${suffix}`;
}

function validateJobName(jobName: string): string | undefined {
  if (jobName === '') return 'Enter a job name.';
  if (jobName.length > MAX_JOB_NAME_LENGTH) {
    return `Job names can have up to ${MAX_JOB_NAME_LENGTH} characters.`;
  }
  if (!JOB_NAME_PATTERN.test(jobName)) {
    return 'Job names can contain letters, numbers, spaces and + = , . @ - _';
  }
  return undefined;
}

function validateRoleName(roleName: string): string | undefined {
  if (roleName === '') return 'Enter an IAM role name.';
  if (roleName.length > MAX_ROLE_NAME_LENGTH) {
    return `IAM role names can have up to ${MAX_ROLE_NAME_LENGTH} characters.`;
  }
  if (!ROLE_NAME_PATTERN.test(roleName)) {
    return 'IAM role names can contain letters, numbers and + = , . @ - _';
  }
  return undefined;
}

/** Whether the header row names the column; a quoted name counts too. */
function hasHashColumn(csv: string): boolean {
  const [header = ''] = csv.split(/\r?\n/, 1);
  return header.split(',').some((name) => name.replaceAll('"', '').trim() === PASSWORD_HASH_COLUMN);
}

function validateFile(
  file: File | null,
  csv: string | null,
  hasPasswordHashes: boolean,
): string | undefined {
  if (!file) return 'Choose a CSV file.';
  if (file.size > MAX_CSV_BYTES) return 'The CSV file can be at most 5 MB.';
  if (csv === null) return 'The CSV file could not be read.';
  if (csv.trim() === '') return 'The CSV file is empty.';
  if (hasPasswordHashes && !hasHashColumn(csv)) {
    return `The CSV file has no ${PASSWORD_HASH_COLUMN} column.`;
  }
  return undefined;
}

export function validateImportJobForm(form: ImportJobForm): ImportJobErrors {
  return {
    jobName: validateJobName(form.jobName.trim()),
    newRoleName:
      form.roleChoice === 'create' ? validateRoleName(form.newRoleName.trim()) : undefined,
    existingRoleArn:
      form.roleChoice === 'existing' && form.existingRoleArn === ''
        ? 'Choose an IAM role.'
        : undefined,
    file: validateFile(form.file, form.csv, form.hasPasswordHashes),
  };
}

export function hasImportJobErrors(errors: ImportJobErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}
