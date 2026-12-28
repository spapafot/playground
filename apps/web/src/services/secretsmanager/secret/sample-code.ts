import type { Health } from '../../../api/types';
import { DEFAULT_REGION } from '../../../config';

export interface CodeSample {
  id: string;
  label: string;
  /** The packages that the code needs. */
  installCommand: string;
  code: (secretName: string) => string;
  /** The variable that names the certificate which the language has to trust. */
  certificateVariable: string;
}

/** The emulator writes it next to its CA certificate. */
const CREDENTIALS_FILE_NAME = 'emulator_credentials';
const LAST_PATH_PART = /[^/\\]+$/;

/** A string in JavaScript and in Python. */
function literal(text: string): string {
  return JSON.stringify(text);
}

/** A single-quoted shell word; a quote inside becomes '\''. */
function shellQuote(text: string): string {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

export const SDK_SAMPLES: readonly CodeSample[] = [
  {
    id: 'javascript',
    label: 'JavaScript',
    installCommand: 'npm install @aws-sdk/client-secrets-manager',
    code: (
      secretName,
    ) => `import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

const client = new SecretsManagerClient({ region: '${DEFAULT_REGION}' });

// VersionStage defaults to AWSCURRENT
const { SecretString } = await client.send(
  new GetSecretValueCommand({ SecretId: ${literal(secretName)} }),
);
`,
    certificateVariable: 'NODE_EXTRA_CA_CERTS',
  },
  {
    id: 'python',
    label: 'Python 3',
    installCommand: 'pip install boto3',
    code: (secretName) => `import boto3

client = boto3.client("secretsmanager", region_name="${DEFAULT_REGION}")

# VersionStage defaults to AWSCURRENT
response = client.get_secret_value(SecretId=${literal(secretName)})
secret_string = response["SecretString"]
`,
    certificateVariable: 'AWS_CA_BUNDLE',
  },
];

export const CACHING_SAMPLE: CodeSample = {
  id: 'python',
  label: 'Python 3',
  installCommand: 'pip install boto3 aws-secretsmanager-caching',
  code: (secretName) => `import boto3
from aws_secretsmanager_caching import SecretCache

client = boto3.client("secretsmanager", region_name="${DEFAULT_REGION}")

# Reads the secret once, then again when the cached value is an hour old
cache = SecretCache(client=client)
secret_string = cache.get_secret_string(${literal(secretName)})
`,
  certificateVariable: 'AWS_CA_BUNDLE',
};

/** What a sample needs to reach the emulator in place of AWS. */
export function emulatorVariables(
  { endpoint, caFile }: Pick<Health, 'endpoint' | 'caFile'>,
  { certificateVariable }: CodeSample,
): string {
  const credentialsFile = caFile.replace(LAST_PATH_PART, CREDENTIALS_FILE_NAME);
  return [
    `export AWS_ENDPOINT_URL=${endpoint}`,
    `export AWS_SHARED_CREDENTIALS_FILE=${shellQuote(credentialsFile)}`,
    `export ${certificateVariable}=${shellQuote(caFile)}`,
  ].join('\n');
}
