import type { CreatedAccessKey } from '../iam-types';

export type AccessKeyUseCase =
  'CLI' | 'LOCAL_CODE' | 'APP_ON_AWS' | 'THIRD_PARTY_SERVICE' | 'APP_OUTSIDE_AWS' | 'OTHER';

export const STEP_INDEX = { bestPractices: 0, description: 1, retrieve: 2 } as const;
export const STEP_TITLES = [
  'Access key best practices & alternatives',
  'Set description tag',
  'Retrieve access keys',
];

const MAX_DESCRIPTION_LENGTH = 256;
/** Letters, numbers, spaces and _ . : / = + - @, as the console's constraint says. */
const DESCRIPTION_PATTERN = /^[\p{L}\p{N}\s_.:/=+\-@]*$/u;
const CSV_HEADER = 'Access key ID,Secret access key';

export interface UseCaseOption {
  value: AccessKeyUseCase;
  label: string;
  description: string;
  /** The alternative the console recommends after a pick (convention); none for "Other". */
  recommendation: string | null;
}

export const USE_CASE_OPTIONS: UseCaseOption[] = [
  {
    value: 'CLI',
    label: 'Command Line Interface (CLI)',
    description:
      'You plan to use this access key to enable the AWS CLI to access your AWS account.',
    recommendation:
      'Use AWS CloudShell, a browser-based CLI, to run commands, or use the AWS CLI V2 with ' +
      'authentication through a user in IAM Identity Center.',
  },
  {
    value: 'LOCAL_CODE',
    label: 'Local code',
    description:
      'You plan to use this access key to enable application code in a local development environment to access your AWS account.',
    recommendation:
      'Use an integrated development environment (IDE) that supports the AWS Toolkit, which ' +
      'authenticates through IAM Identity Center.',
  },
  {
    value: 'APP_ON_AWS',
    label: 'Application running on an AWS compute service',
    description:
      'You plan to use this access key to enable application code running on an AWS compute service like Amazon EC2, Amazon ECS, or AWS Lambda to access your AWS account.',
    recommendation:
      'Assign an IAM role to compute resources like EC2 instances or Lambda functions to supply ' +
      'temporary credentials automatically.',
  },
  {
    value: 'THIRD_PARTY_SERVICE',
    label: 'Third-party service',
    description:
      'You plan to use this access key to enable access for a third-party application or service that monitors or manages your AWS resources.',
    recommendation:
      'Use temporary security credentials (IAM roles) instead of long-term access keys.',
  },
  {
    value: 'APP_OUTSIDE_AWS',
    label: 'Application running outside AWS',
    description:
      'You plan to use this access key to authenticate workloads running in your data center or other infrastructure outside of AWS that needs to access your AWS resources.',
    recommendation:
      'Use IAM Roles Anywhere to generate temporary security credentials for workloads outside ' +
      'AWS.',
  },
  {
    value: 'OTHER',
    label: 'Other',
    description: 'Your use case is not listed here.',
    recommendation: null,
  },
];

export interface BestPracticesValues {
  useCase: AccessKeyUseCase | null;
  isConfirmed: boolean;
}

export interface BestPracticesErrors {
  useCase?: string;
  confirmation?: string;
}

export function findUseCaseOption(useCase: AccessKeyUseCase | null): UseCaseOption | undefined {
  return USE_CASE_OPTIONS.find((option) => option.value === useCase);
}

export function validateBestPractices(values: BestPracticesValues): BestPracticesErrors {
  if (!values.useCase) return { useCase: 'Choose a use case.' };
  if (!values.isConfirmed) {
    return { confirmation: 'Confirm that you want to create an access key.' };
  }
  return {};
}

export function validateDescription(description: string): string | undefined {
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (!DESCRIPTION_PATTERN.test(description)) {
    return 'Use letters, numbers, spaces and _ . : / = + - @ only.';
  }
  return undefined;
}

/** The "Download .csv file" content, in the console's column order. */
export function buildAccessKeysCsv(
  accessKey: Pick<CreatedAccessKey, 'accessKeyId' | 'secretAccessKey'>,
): string {
  return `${CSV_HEADER}\n${accessKey.accessKeyId},${accessKey.secretAccessKey}\n`;
}

export function accessKeysCsvFileName(userName: string): string {
  return `${userName}_accessKeys.csv`;
}
