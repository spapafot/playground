export const MAX_CSV_BYTES = 5 * 1024 * 1024;
const MAX_JOB_NAME_LENGTH = 128;
const MAX_ROLE_NAME_LENGTH = 64;
const JOB_NAME_PATTERN = /^[\w\s+=,.@-]+$/;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]+$/;
const RANDOM_SUFFIX_LENGTH = 6;
const RANDOM_RADIX = 36;

export type RoleChoice = 'create' | 'existing';

export interface ImportJobForm {
  jobName: string;
  roleChoice: RoleChoice;
  newRoleName: string;
  existingRoleArn: string;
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

function validateFile(file: File | null, csv: string | null): string | undefined {
  if (!file) return 'Choose a CSV file.';
  if (file.size > MAX_CSV_BYTES) return 'The CSV file can be at most 5 MB.';
  if (csv === null) return 'The CSV file could not be read.';
  if (csv.trim() === '') return 'The CSV file is empty.';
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
    file: validateFile(form.file, form.csv),
  };
}

export function hasImportJobErrors(errors: ImportJobErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}
