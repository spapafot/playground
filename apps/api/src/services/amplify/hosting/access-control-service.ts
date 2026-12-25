import {
  GetAppCommand,
  ListBranchesCommand,
  UpdateAppCommand,
  UpdateBranchCommand,
  type App,
  type Branch,
} from '@aws-sdk/client-amplify';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { afterFinalStep, withReportedRollback } from '../../shared/reported-rollback.js';
import type { AmplifyContext } from '../amplify-context.js';
import { validationError } from './request-errors.js';

const BRANCHES_PAGE_SIZE = 50;
const LEFTOVER_TEXT = 'Reload the page to see the access settings that are stored now.';

/**
 * One row of the Access control table. The emulator keeps stored credentials only as a one-way
 * hash, so neither the username nor the password can be read back: the page shows "-" for the
 * username and "********" for the password of a restricted branch that has credentials.
 */
export interface BranchAccessDto {
  branchName: string;
  /** "Restricted - password required" when true, "Publicly viewable" when false. */
  restricted: boolean;
  /** Whether credentials are stored, so the branch can stay restricted without a new password. */
  hasCredentials: boolean;
}

export interface AccessControlDto {
  /**
   * "Manage access for all branches": the app-wide password protects every branch. The branch
   * rows then report their own settings, which Playground turns off.
   */
  allBranches: boolean;
  /** Whether the app stores credentials, so it can stay restricted without a new password. */
  appHasCredentials: boolean;
  branches: BranchAccessDto[];
}

/** A row of Manage access. Username and password are both set, or both left out to keep them. */
export interface AccessSettingInput {
  restricted: boolean;
  username?: string;
  password?: string;
}

export interface BranchAccessInput extends AccessSettingInput {
  branchName: string;
}

export type AccessControlInput = (
  | { allBranches: true; setting: AccessSettingInput }
  | {
      allBranches: false;
      /** The rows that the user changed. The branches that are left out keep their setting. */
      branches: BranchAccessInput[];
    }
) & {
  /** What the page was opened with. A save is refused when the part that it replaces changed. */
  loaded?: AccessControlDto;
};

async function listBranchRecords(context: AmplifyContext, appId: string): Promise<Branch[]> {
  const branches: Branch[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .amplify()
      .send(new ListBranchesCommand({ appId, maxResults: BRANCHES_PAGE_SIZE, nextToken }));
    branches.push(...(page.branches ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return branches;
}

async function getAppRecord(context: AmplifyContext, appId: string): Promise<Partial<App>> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return app ?? {};
}

/** The basicAuthCredentials value: base64 of "username:password". */
export function encodeBasicAuthCredentials(username: string, password: string): string {
  return Buffer.from(`${username}:${password}`, 'utf8').toString('base64');
}

function newCredentials(setting: AccessSettingInput): string | undefined {
  if (!setting.restricted || !setting.username || !setting.password) return undefined;
  return encodeBasicAuthCredentials(setting.username, setting.password);
}

function toAccessControlDto(app: Partial<App>, branches: Branch[]): AccessControlDto {
  return {
    allBranches: app.enableBasicAuth ?? false,
    appHasCredentials: Boolean(app.basicAuthCredentials),
    branches: branches.map((branch) => ({
      branchName: branch.branchName ?? '',
      restricted: branch.enableBasicAuth ?? false,
      hasCredentials: Boolean(branch.basicAuthCredentials),
    })),
  };
}

export async function getAccessControl(
  context: AmplifyContext,
  appId: string,
): Promise<AccessControlDto> {
  const app = await getAppRecord(context, appId);
  return toAccessControlDto(app, await listBranchRecords(context, appId));
}

/** The settings of a save that replaces those of every branch, in the order of the branches. */
function everySetting(accessControl: AccessControlDto) {
  const branches = Object.fromEntries(
    accessControl.branches.map((branch) => [branch.branchName, branch]),
  );
  return { ...accessControl, branches };
}

/** The switch, and only the rows that are saved: the other ones stay as they are now. */
function savedRows({ allBranches, branches }: AccessControlDto, inputs: BranchAccessInput[]) {
  const savedNames = new Set(inputs.map((input) => input.branchName));
  return {
    allBranches,
    branches: Object.fromEntries(
      branches
        .filter((branch) => savedNames.has(branch.branchName))
        .map((branch) => [branch.branchName, branch]),
    ),
  };
}

function assertLoadedAccess(input: AccessControlInput, current: AccessControlDto): void {
  if (!input.loaded) return;
  const partOf = (accessControl: AccessControlDto) =>
    input.allBranches ? everySetting(accessControl) : savedRows(accessControl, input.branches);
  assertLoadedState('The access control', partOf(input.loaded), partOf(current));
}

async function restrictAllBranches(
  context: AmplifyContext,
  app: Partial<App>,
  branches: Branch[],
  setting: AccessSettingInput,
): Promise<void> {
  const appId = app.appId ?? '';
  const credentials = newCredentials(setting);
  if (!credentials && !app.basicAuthCredentials) {
    throw validationError('Enter a username and password for all branches.');
  }
  const client = context.amplify();
  await client.send(
    new UpdateAppCommand({
      appId,
      enableBasicAuth: true,
      ...(credentials ? { basicAuthCredentials: credentials } : {}),
    }),
  );
  // Not undone after a failure: a cleared password cannot come back, and without the app's one
  // its branch would be public
  await afterFinalStep(
    'The access setting for all branches was saved, but some branches still ask for their own password.',
    async () => {
      for (const branch of branches) {
        // The emulator checks a branch's own stored credentials before the app's, even with the
        // branch's protection off, so they are cleared for the app-wide password to apply
        const clearCredentials = Boolean(branch.basicAuthCredentials);
        if (!branch.enableBasicAuth && !clearCredentials) continue;
        await client.send(
          new UpdateBranchCommand({
            appId,
            branchName: branch.branchName,
            enableBasicAuth: false,
            ...(clearCredentials ? { basicAuthCredentials: '' } : {}),
          }),
        );
      }
    },
  );
}

async function openAllBranches(
  context: AmplifyContext,
  app: Partial<App>,
  branches: Branch[],
): Promise<void> {
  const appId = app.appId ?? '';
  const client = context.amplify();
  await withReportedRollback(LEFTOVER_TEXT, async (onFailure) => {
    for (const { branchName, enableBasicAuth } of branches) {
      if (!enableBasicAuth) continue;
      await client.send(new UpdateBranchCommand({ appId, branchName, enableBasicAuth: false }));
      onFailure(
        () => client.send(new UpdateBranchCommand({ appId, branchName, enableBasicAuth: true })),
        `The branch ${branchName} is public now.`,
      );
    }
    if (!app.enableBasicAuth) return;
    await client.send(new UpdateAppCommand({ appId, enableBasicAuth: false }));
  });
}

async function applyBranchAccess(
  context: AmplifyContext,
  app: Partial<App>,
  branches: Branch[],
  inputs: BranchAccessInput[],
): Promise<void> {
  const appId = app.appId ?? '';
  const branchesByName = new Map(branches.map((branch) => [branch.branchName ?? '', branch]));
  // Every row is checked before the first write, so a refused save changes nothing
  const updates = inputs.map((input) => {
    const branch = branchesByName.get(input.branchName);
    if (!branch) throw validationError(`The branch ${input.branchName} does not exist.`);
    const credentials = newCredentials(input);
    if (input.restricted && !credentials && !branch.basicAuthCredentials) {
      throw validationError(`Enter a username and password for ${input.branchName}.`);
    }
    return { branch, input, credentials };
  });

  const client = context.amplify();
  await withReportedRollback(LEFTOVER_TEXT, async (onFailure) => {
    for (const { branch, input, credentials } of updates) {
      const wasRestricted = branch.enableBasicAuth ?? false;
      if (wasRestricted === input.restricted && !credentials) continue;
      const { branchName } = input;
      const setRestricted = (enableBasicAuth: boolean, basicAuthCredentials?: string) =>
        client.send(
          new UpdateBranchCommand({ appId, branchName, enableBasicAuth, basicAuthCredentials }),
        );
      await setRestricted(input.restricted, credentials);
      onFailure(async () => {
        if (wasRestricted !== input.restricted) await setRestricted(wasRestricted);
        // The old password was stored only as a hash, so it cannot come back
        if (credentials && branch.basicAuthCredentials) throw new Error('The password is new.');
      }, `The new access setting of ${branchName} was saved.`);
    }
    // Last, so that no branch is public between two calls
    if (app.enableBasicAuth) {
      await client.send(new UpdateAppCommand({ appId, enableBasicAuth: false }));
    }
  });
}

/**
 * Saves Manage access. With "all branches" the app's password protection is set and the
 * branches' own is turned off; otherwise the app's is turned off and each listed branch is set.
 * A restricted row without a new username and password keeps the stored credentials.
 */
export async function updateAccessControl(
  context: AmplifyContext,
  appId: string,
  input: AccessControlInput,
): Promise<AccessControlDto> {
  const app = { ...(await getAppRecord(context, appId)), appId };
  const branches = await listBranchRecords(context, appId);
  assertLoadedAccess(input, toAccessControlDto(app, branches));
  if (!input.allBranches) {
    await applyBranchAccess(context, app, branches, input.branches);
  } else if (input.setting.restricted) {
    await restrictAllBranches(context, app, branches, input.setting);
  } else {
    await openAllBranches(context, app, branches);
  }
  return getAccessControl(context, appId);
}
