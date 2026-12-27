import type { RegistryInfo } from './ecr-types';

export type PushCommandsPlatform = 'unix' | 'windows';

export interface PushCommandStep {
  id: 'login' | 'build' | 'tag' | 'push';
  description: string;
  command: string;
}

const IMAGE_TAG = 'latest';

/** Single quotes keep spaces and "$" literal in both bash and PowerShell. */
function quote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function bashQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

function loginCommand(registry: RegistryInfo, platform: PushCommandsPlatform): string {
  const getPassword = `aws ecr get-login-password --region ${registry.region} --endpoint-url ${registry.endpoint}`;
  const dockerLogin = `docker login --username AWS --password-stdin ${registry.host}`;
  if (platform === 'unix') {
    return [
      `AWS_CONFIG_FILE=${bashQuote(registry.configFile)}`,
      `AWS_SHARED_CREDENTIALS_FILE=${bashQuote(registry.credentialsFile)}`,
      `${getPassword} --ca-bundle ${bashQuote(registry.caFile)} | ${dockerLogin}`,
    ].join(' ');
  }
  // In a UTF-8 console, a pipe of Windows PowerShell puts a byte order mark before the password,
  // and the registry refuses it. cmd passes the bytes on as they are, and keeps the variables to
  // this one command
  const command = [
    `set "AWS_CONFIG_FILE=${registry.configFile}"`,
    `set "AWS_SHARED_CREDENTIALS_FILE=${registry.credentialsFile}"`,
    `${getPassword} --ca-bundle "${registry.caFile}" | ${dockerLogin}`,
  ].join(' && ');
  return `cmd /c ${quote(command)}`;
}

/** The console's four push steps, with the emulator's registry, credentials and CA. */
export function buildPushCommands(input: {
  registry: RegistryInfo;
  repositoryName: string;
  platform: PushCommandsPlatform;
}): PushCommandStep[] {
  const { registry, repositoryName, platform } = input;
  const localImage = `${repositoryName}:${IMAGE_TAG}`;
  const registryImage = `${registry.host}/${localImage}`;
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
      id: 'tag',
      description:
        'After the build completes, tag your image so you can push the image to this repository:',
      command: `docker tag ${localImage} ${registryImage}`,
    },
    {
      id: 'push',
      description: 'Run the following command to push this image to your repository:',
      command: `docker push ${registryImage}`,
    },
  ];
}
