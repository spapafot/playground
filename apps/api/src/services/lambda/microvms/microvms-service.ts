import {
  CreateMicrovmAuthTokenCommand,
  CreateMicrovmShellAuthTokenCommand,
  GetMicrovmCommand,
  ListMicrovmsCommand,
  ResumeMicrovmCommand,
  RunMicrovmCommand,
  SuspendMicrovmCommand,
  TerminateMicrovmCommand,
} from '@aws-sdk/client-lambda-microvms';
import type { LambdaContext } from '../lambda-context.js';
import {
  toMicrovmDetail,
  toMicrovmSummary,
  type IdlePolicySettings,
  type MicrovmDetail,
  type MicrovmSummary,
} from './microvm-mappers.js';

export interface RunMicrovmInput {
  imageName: string;
  imageVersion?: string;
  executionRoleArn?: string;
  maximumDurationInSeconds?: number;
  idlePolicy?: IdlePolicySettings;
  /** Allows shell tokens; HTTP access is always on. */
  shellAccess: boolean;
  /** Without one the MicroVM reaches the internet, whatever its image uses. */
  networkConnectorArn?: string;
}

/** The headers a request to the MicroVM carries. */
export type AuthTokenHeaders = Record<string, string>;

/** The connectors AWS manages for every account, for example HTTP_INGRESS. */
function managedConnectorArn(region: string, connector: string): string {
  return `arn:aws:lambda:${region}:aws:network-connector:aws-network-connector:${connector}`;
}

export async function listMicrovms(
  context: LambdaContext,
  imageName?: string,
): Promise<MicrovmSummary[]> {
  const microvms: MicrovmSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .lambdaMicrovms()
      .send(new ListMicrovmsCommand({ imageIdentifier: imageName, nextToken }));
    microvms.push(...(page.items ?? []).map(toMicrovmSummary));
    nextToken = page.nextToken ?? undefined;
  } while (nextToken);
  return microvms;
}

export async function getMicrovm(
  context: LambdaContext,
  microvmId: string,
): Promise<MicrovmDetail> {
  const microvm = await context
    .lambdaMicrovms()
    .send(new GetMicrovmCommand({ microvmIdentifier: microvmId }));
  return toMicrovmDetail(microvm);
}

export async function runMicrovm(
  context: LambdaContext,
  input: RunMicrovmInput,
): Promise<MicrovmDetail> {
  const ingress = ['HTTP_INGRESS', ...(input.shellAccess ? ['SHELL_INGRESS'] : [])];
  const microvm = await context.lambdaMicrovms().send(
    new RunMicrovmCommand({
      imageIdentifier: input.imageName,
      imageVersion: input.imageVersion,
      executionRoleArn: input.executionRoleArn,
      maximumDurationInSeconds: input.maximumDurationInSeconds,
      idlePolicy: input.idlePolicy,
      ingressNetworkConnectors: ingress.map((name) => managedConnectorArn(context.region, name)),
      egressNetworkConnectors: input.networkConnectorArn ? [input.networkConnectorArn] : undefined,
    }),
  );
  return toMicrovmDetail(microvm);
}

export type MicrovmAction = 'suspend' | 'resume' | 'terminate';

export async function changeMicrovmState(
  context: LambdaContext,
  microvmId: string,
  action: MicrovmAction,
): Promise<void> {
  const input = { microvmIdentifier: microvmId };
  const microvms = context.lambdaMicrovms();
  if (action === 'suspend') await microvms.send(new SuspendMicrovmCommand(input));
  else if (action === 'resume') await microvms.send(new ResumeMicrovmCommand(input));
  else await microvms.send(new TerminateMicrovmCommand(input));
}

/** A token for HTTP requests to one port of the MicroVM, or to every port without one. */
export async function createAuthToken(
  context: LambdaContext,
  microvmId: string,
  expirationInMinutes: number,
  port?: number,
): Promise<AuthTokenHeaders> {
  const { authToken } = await context.lambdaMicrovms().send(
    new CreateMicrovmAuthTokenCommand({
      microvmIdentifier: microvmId,
      expirationInMinutes,
      allowedPorts: [port === undefined ? { allPorts: {} } : { port }],
    }),
  );
  return authToken ?? {};
}

/** A token for shell commands, which a MicroVM accepts when it runs with shell access. */
export async function createShellAuthToken(
  context: LambdaContext,
  microvmId: string,
  expirationInMinutes: number,
): Promise<AuthTokenHeaders> {
  const { authToken } = await context
    .lambdaMicrovms()
    .send(
      new CreateMicrovmShellAuthTokenCommand({ microvmIdentifier: microvmId, expirationInMinutes }),
    );
  return authToken ?? {};
}
