import {
  GetAppCommand,
  UpdateAppCommand,
  UpdateBranchCommand,
  type Stage,
} from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import { toAppDto, toBranchDto, type AppDto, type BranchDto } from '../amplify-mappers.js';
import { listBranches } from '../amplify-service.js';
import { conflictError, validationError } from '../hosting/request-errors.js';

/** Edit general settings, the service role page and the repository settings page. */
export interface GeneralSettingsInput {
  name?: string;
  description?: string;
  /** Null (or empty) removes the service role. */
  iamServiceRoleArn?: string | null;
  /** Git apps only. */
  repository?: string;
}

/** The branch Edit dialog and the other UpdateBranch settings. */
export interface BranchSettingsInput {
  description?: string;
  stage?: Stage;
  framework?: string;
  enableAutoBuild?: boolean;
  enableSkewProtection?: boolean;
  enablePerformanceMode?: boolean;
  /** "URL Prefix": names the branch's site, so it is unique within the app. */
  displayName?: string;
}

export async function updateGeneralSettings(
  context: AmplifyContext,
  appId: string,
  input: GeneralSettingsInput,
): Promise<AppDto> {
  if (input.repository !== undefined) {
    // The emulator would connect a repository to a manual deploy app; the console never does
    const { app } = await context.amplify().send(new GetAppCommand({ appId }));
    if (!app?.repository) {
      throw validationError('This app was deployed without Git and has no repository.');
    }
  }
  const { iamServiceRoleArn, ...fields } = input;
  const { app } = await context.amplify().send(
    new UpdateAppCommand({
      appId,
      ...fields,
      ...(iamServiceRoleArn !== undefined ? { iamServiceRoleArn: iamServiceRoleArn ?? '' } : {}),
    }),
  );
  return toAppDto(app ?? {});
}

/** The emulator accepts any display name, a taken one included; the site path needs it unique. */
async function assertDisplayNameFree(
  context: AmplifyContext,
  appId: string,
  branchName: string,
  displayName: string,
): Promise<void> {
  const branches = await listBranches(context, appId);
  const owner = branches.find(
    (branch) =>
      branch.branchName !== branchName &&
      branch.displayName.toLowerCase() === displayName.toLowerCase(),
  );
  if (owner) {
    throw conflictError(
      `The URL prefix ${displayName} is taken by the branch ${owner.branchName}.`,
    );
  }
}

export async function updateBranchSettings(
  context: AmplifyContext,
  appId: string,
  branchName: string,
  input: BranchSettingsInput,
): Promise<BranchDto> {
  if (input.displayName !== undefined) {
    await assertDisplayNameFree(context, appId, branchName, input.displayName);
  }
  const { branch } = await context
    .amplify()
    .send(new UpdateBranchCommand({ appId, branchName, ...input }));
  return toBranchDto(branch ?? {}, appId, context.apiPort);
}
