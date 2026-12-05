import type { RegistryInfo } from './ecr-types';

export type PushCommandsPlatform = 'unix' | 'windows';

export interface PushCommandStep {
  id: 'login' | 'build' | 'import' | 'pull';
  description: string;
  command: string;
}

const IMAGE_TAG = 'latest';
const ARCHIVE_CONTENT_TYPE = 'application/x-tar';

/** Single quotes keep spaces and "$" literal in both bash and PowerShell. */
function quote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function bashQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

function loginCommand(registry: RegistryInfo, platform: PushCommandsPlatform): string {
  const getPassword = (caFile: string) =>
    `aws ecr get-login-password --region ${registry.region} --endpoint-url ${registry.endpoint} --ca-bundle ${caFile}`;
  const dockerLogin = `docker login --username AWS --password-stdin ${registry.host}`;
  if (platform === 'unix') {
    return [
      `AWS_CONFIG_FILE=${bashQuote(registry.configFile)}`,
      `AWS_SHARED_CREDENTIALS_FILE=${bashQuote(registry.credentialsFile)}`,
      `${getPassword(bashQuote(registry.caFile))} | ${dockerLogin}`,
    ].join(' ');
  }
  // PowerShell has no per-command environment, so the variables are removed again afterwards
  return [
    `$env:AWS_CONFIG_FILE = ${quote(registry.configFile)}`,
    `$env:AWS_SHARED_CREDENTIALS_FILE = ${quote(registry.credentialsFile)}`,
    `${getPassword(quote(registry.caFile))} | ${dockerLogin}`,
    'Remove-Item Env:AWS_CONFIG_FILE, Env:AWS_SHARED_CREDENTIALS_FILE',
  ].join('; ');
}

/** The file `docker save` writes: the repository name with "/" replaced, as file names can't hold it. */
export function archiveFileName(repositoryName: string): string {
  return `${repositoryName.replaceAll('/', '-')}.tar`;
}

export function importUrl(apiOrigin: string, repositoryName: string, tag: string): string {
  return `${apiOrigin}/api/ecr/repositories/${encodeURIComponent(repositoryName)}/images/import?tag=${tag}`;
}

/**
 * The console's four push steps, adapted to the emulator: its registry accepts docker login and
 * pull but refuses docker push, so step 3 saves the image and imports it through Playground.
 */
export function buildPushCommands(input: {
  registry: RegistryInfo;
  repositoryName: string;
  apiOrigin: string;
  platform: PushCommandsPlatform;
}): PushCommandStep[] {
  const { registry, repositoryName, apiOrigin, platform } = input;
  const archive = archiveFileName(repositoryName);
  const curl = platform === 'windows' ? 'curl.exe' : 'curl';
  return [
    {
      id: 'login',
      description:
        "Retrieve an authentication token and authenticate your Docker client to your registry. The AWS CLI signs with the emulator's own credentials and trusts its CA certificate:",
      command: loginCommand(registry, platform),
    },
    {
      id: 'build',
      description:
        'Build your Docker image using the following command. You can skip this step if your image is already built:',
      command: `docker build -t ${repositoryName} .`,
    },
    {
      id: 'import',
      description:
        "The emulator's registry does not accept docker push. Save the image and import it into this repository through Playground:",
      command: [
        `docker save ${repositoryName}:${IMAGE_TAG} -o ${archive}`,
        `${curl} --fail-with-body --data-binary "@${archive}" -H "Content-Type: ${ARCHIVE_CONTENT_TYPE}" "${importUrl(apiOrigin, repositoryName, IMAGE_TAG)}"`,
      ].join('\n'),
    },
    {
      id: 'pull',
      description: 'Pull the image from the repository to check it:',
      command: `docker pull ${registry.host}/${repositoryName}:${IMAGE_TAG}`,
    },
  ];
}
