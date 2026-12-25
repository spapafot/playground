import {
  type BrowserProfileSummary,
  type BrowserSummary,
  CreateBrowserCommand,
  CreateBrowserProfileCommand,
  DeleteBrowserCommand,
  DeleteBrowserProfileCommand,
  GetBrowserCommand,
  GetBrowserProfileCommand,
  type GetBrowserProfileResponse,
  type GetBrowserResponse,
  GetCodeInterpreterCommand,
  type GetCodeInterpreterResponse,
  ListBrowserProfilesCommand,
  ListBrowsersCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { readBack } from '../../shared/read-back.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { type TagMap, tagsOrNone } from '../shared/tags-service.js';
import { parseS3Uri, toIsoString } from './tools-format.js';

/** The only network mode Playground offers; the built-in browser uses it too. */
const BROWSER_NETWORK_MODE = 'PUBLIC';

export interface BrowserSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  /** aws.browser.v1: its ARN names a "browser", custom ones a "browser-custom". */
  builtIn: boolean;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface BrowserRecordingDto {
  enabled: boolean;
  bucket: string | null;
  prefix: string | null;
}

export interface BrowserDto extends BrowserSummaryDto {
  networkMode: string | null;
  executionRoleArn: string | null;
  recording: BrowserRecordingDto | null;
}

export interface BrowserProfileDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface CodeInterpreterDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  builtIn: boolean;
  networkMode: string | null;
  executionRoleArn: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
}

export interface CreateBrowserInput {
  name: string;
  description?: string;
  /** Needed with a recording: the role that writes it to S3. */
  executionRoleArn?: string;
  /** "s3://bucket/prefix/" turns session recording on. */
  recordingS3Uri?: string;
  tags?: TagMap;
}

export interface CreateBrowserProfileInput {
  name: string;
  description?: string;
  tags?: TagMap;
}

/** Built-in tools are AWS-owned ("browser/aws.browser.v1"); custom ones "browser-custom/<id>". */
export function isBuiltInToolArn(arn: string): boolean {
  return /:(browser|code-interpreter)\//.test(arn);
}

export function toBrowserSummaryDto(
  browser: BrowserSummary | GetBrowserResponse,
): BrowserSummaryDto {
  const arn = browser.browserArn ?? '';
  return {
    id: browser.browserId ?? '',
    arn,
    name: browser.name ?? browser.browserId ?? '',
    description: browser.description ?? null,
    status: browser.status ?? null,
    builtIn: isBuiltInToolArn(arn),
    createdAt: toIsoString(browser.createdAt),
    lastUpdatedAt: toIsoString(browser.lastUpdatedAt),
  };
}

export function toBrowserDto(browser: GetBrowserResponse): BrowserDto {
  const recording = browser.recording;
  return {
    ...toBrowserSummaryDto(browser),
    networkMode: browser.networkConfiguration?.networkMode ?? null,
    executionRoleArn: browser.executionRoleArn ?? null,
    recording: recording
      ? {
          enabled: recording.enabled ?? false,
          bucket: recording.s3Location?.bucket ?? null,
          prefix: recording.s3Location?.prefix ?? null,
        }
      : null,
  };
}

export function toBrowserProfileDto(
  profile: BrowserProfileSummary | GetBrowserProfileResponse,
): BrowserProfileDto {
  return {
    id: profile.profileId ?? '',
    arn: profile.profileArn ?? '',
    name: profile.name ?? profile.profileId ?? '',
    description: profile.description ?? null,
    status: profile.status ?? null,
    createdAt: toIsoString(profile.createdAt),
    lastUpdatedAt: toIsoString(profile.lastUpdatedAt),
  };
}

export function toCodeInterpreterDto(
  codeInterpreter: GetCodeInterpreterResponse,
): CodeInterpreterDto {
  const arn = codeInterpreter.codeInterpreterArn ?? '';
  return {
    id: codeInterpreter.codeInterpreterId ?? '',
    arn,
    name: codeInterpreter.name ?? codeInterpreter.codeInterpreterId ?? '',
    description: codeInterpreter.description ?? null,
    status: codeInterpreter.status ?? null,
    builtIn: isBuiltInToolArn(arn),
    networkMode: codeInterpreter.networkConfiguration?.networkMode ?? null,
    executionRoleArn: codeInterpreter.executionRoleArn ?? null,
    createdAt: toIsoString(codeInterpreter.createdAt),
    lastUpdatedAt: toIsoString(codeInterpreter.lastUpdatedAt),
  };
}

/** The built-in browser and every custom browser. */
export async function listBrowsers(context: AgentCoreContext): Promise<BrowserSummaryDto[]> {
  const browsers: BrowserSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListBrowsersCommand({ nextToken }));
    browsers.push(...(response.browserSummaries ?? []).map(toBrowserSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return browsers;
}

export async function getBrowser(context: AgentCoreContext, id: string): Promise<BrowserDto> {
  const response = await context.control().send(new GetBrowserCommand({ browserId: id }));
  return toBrowserDto(response);
}

export async function createBrowser(
  context: AgentCoreContext,
  input: CreateBrowserInput,
): Promise<BrowserDto> {
  const response = await context.control().send(
    new CreateBrowserCommand({
      name: input.name,
      description: input.description,
      executionRoleArn: input.executionRoleArn,
      networkConfiguration: { networkMode: BROWSER_NETWORK_MODE },
      recording: input.recordingS3Uri
        ? { enabled: true, s3Location: parseS3Uri(input.recordingS3Uri) }
        : undefined,
      tags: tagsOrNone(input.tags),
    }),
  );
  return readBack('The browser was created', () => getBrowser(context, response.browserId ?? ''));
}

/** The built-in browser cannot be deleted (the emulator answers 404). */
export async function deleteBrowser(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteBrowserCommand({ browserId: id }));
}

export async function listBrowserProfiles(context: AgentCoreContext): Promise<BrowserProfileDto[]> {
  const profiles: BrowserProfileDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListBrowserProfilesCommand({ nextToken }));
    profiles.push(...(response.profileSummaries ?? []).map(toBrowserProfileDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return profiles;
}

export async function getBrowserProfile(
  context: AgentCoreContext,
  id: string,
): Promise<BrowserProfileDto> {
  const response = await context.control().send(new GetBrowserProfileCommand({ profileId: id }));
  return toBrowserProfileDto(response);
}

export async function createBrowserProfile(
  context: AgentCoreContext,
  input: CreateBrowserProfileInput,
): Promise<BrowserProfileDto> {
  const response = await context.control().send(
    new CreateBrowserProfileCommand({
      name: input.name,
      description: input.description,
      tags: tagsOrNone(input.tags),
    }),
  );
  return getBrowserProfile(context, response.profileId ?? '');
}

export async function deleteBrowserProfile(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteBrowserProfileCommand({ profileId: id }));
}

/** ListCodeInterpreters is a stub, so only a known id (aws.codeinterpreter.v1) can be read. */
export async function getCodeInterpreter(
  context: AgentCoreContext,
  id: string,
): Promise<CodeInterpreterDto> {
  const response = await context
    .control()
    .send(new GetCodeInterpreterCommand({ codeInterpreterId: id }));
  return toCodeInterpreterDto(response);
}
