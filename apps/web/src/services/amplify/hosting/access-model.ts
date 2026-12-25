import {
  ALL_BRANCHES_LABEL,
  type AccessControl,
  type AccessControlInput,
  type AccessSettingInput,
} from './hosting-types';

export const PUBLIC_SETTING = 'Publicly viewable';
export const RESTRICTED_SETTING = 'Restricted - password required';
const MASKED_PASSWORD = '********';
const MISSING = '-';
const REQUIRED = 'Required';

export interface AccessRow {
  branchName: string;
  setting: string;
  username: string;
  password: string;
}

/**
 * One row per branch. With "Manage access for all branches" every row shows the app's setting.
 * Usernames cannot be read back (the emulator returns a one-way hash), so they show "-".
 */
export function accessRows(accessControl: AccessControl): AccessRow[] {
  return accessControl.branches.map((branch) => {
    const restricted = accessControl.allBranches || branch.restricted;
    const hasCredentials = accessControl.allBranches
      ? accessControl.appHasCredentials
      : branch.hasCredentials;
    return {
      branchName: branch.branchName,
      setting: restricted ? RESTRICTED_SETTING : PUBLIC_SETTING,
      username: MISSING,
      password: restricted && hasCredentials ? MASKED_PASSWORD : MISSING,
    };
  });
}

/** One row of the Manage access form. Stored credentials are never shown again. */
export interface AccessDraftRow {
  branchName: string;
  restricted: boolean;
  username: string;
  password: string;
  hasCredentials: boolean;
}

export interface AccessDraft {
  allBranches: boolean;
  /** The single "All branches" row. */
  app: AccessDraftRow;
  branches: AccessDraftRow[];
  /** Branches that the user edited and that were deleted elsewhere before the save. */
  deletedBranches: string[];
}

export interface AccessRowErrors {
  username?: string;
  password?: string;
}

export function accessDraft(accessControl: AccessControl): AccessDraft {
  return {
    allBranches: accessControl.allBranches,
    app: {
      branchName: ALL_BRANCHES_LABEL,
      restricted: accessControl.allBranches,
      username: '',
      password: '',
      hasCredentials: accessControl.appHasCredentials,
    },
    branches: accessControl.branches.map((branch) => ({
      branchName: branch.branchName,
      restricted: branch.restricted,
      username: '',
      password: '',
      hasCredentials: branch.hasCredentials,
    })),
    deletedBranches: [],
  };
}

/**
 * A restricted row needs a username and password unless credentials are stored; a new username
 * needs a new password, as the emulator stores them together.
 */
export function accessRowErrors(row: AccessDraftRow): AccessRowErrors {
  if (!row.restricted) {
    return {};
  }
  const errors: AccessRowErrors = {};
  const keepsStored = row.hasCredentials && row.username === '' && row.password === '';
  if (!keepsStored) {
    if (row.username === '') {
      errors.username = REQUIRED;
    }
    if (row.password === '') {
      errors.password = REQUIRED;
    }
  }
  if (row.username.includes(':')) {
    errors.username = 'The username cannot contain ":".';
  }
  return errors;
}

export function hasAccessErrors(errors: AccessRowErrors): boolean {
  return errors.username !== undefined || errors.password !== undefined;
}

function settingInput(row: AccessDraftRow): AccessSettingInput {
  const setting: AccessSettingInput = { restricted: row.restricted };
  if (row.restricted && row.username !== '' && row.password !== '') {
    setting.username = row.username;
    setting.password = row.password;
  }
  return setting;
}

function isRowChanged(row: AccessDraftRow, wasRestricted: boolean | undefined): boolean {
  const hasNewCredentials = row.username !== '' || row.password !== '';
  return row.restricted !== wasRestricted || (row.restricted && hasNewCredentials);
}

/** The rows that a save changes. A stored setting that the user left alone is not checked. */
export function changedAccessRows(draft: AccessDraft, loaded: AccessControl): AccessDraftRow[] {
  if (draft.allBranches) {
    return isRowChanged(draft.app, loaded.allBranches ? true : undefined) ? [draft.app] : [];
  }
  const restrictedByName = new Map(
    loaded.branches.map((branch) => [branch.branchName, branch.restricted]),
  );
  return draft.branches.filter((row) => isRowChanged(row, restrictedByName.get(row.branchName)));
}

/** What a save sends, or null when nothing was changed. */
export function accessInput(draft: AccessDraft, loaded: AccessControl): AccessControlInput | null {
  const rows = changedAccessRows(draft, loaded);
  if (rows.length === 0 && draft.allBranches === loaded.allBranches) {
    return null;
  }
  if (draft.allBranches) {
    return { allBranches: true, setting: settingInput(draft.app), loaded };
  }
  return {
    allBranches: false,
    branches: rows.map((row) => ({ branchName: row.branchName, ...settingInput(row) })),
    loaded,
  };
}

/**
 * The form after a refused save: the rows that the user changed stay as typed, the other ones show
 * the new state. The switch stays, because the typed rows are only shown with it.
 */
export function reapplyAccess(
  opened: AccessDraft,
  current: AccessDraft,
  reopened: AccessDraft,
): AccessDraft {
  const reapplyRow = (before: AccessDraftRow | undefined, now: AccessDraftRow | undefined) =>
    now && isRowChanged(now, before?.restricted)
      ? { restricted: now.restricted, username: now.username, password: now.password }
      : {};
  const rowOf = (draft: AccessDraft, branchName: string) =>
    draft.branches.find((row) => row.branchName === branchName);
  const deletedBranches = current.branches
    .filter((row) => isRowChanged(row, rowOf(opened, row.branchName)?.restricted))
    .map((row) => row.branchName)
    .filter((branchName) => !rowOf(reopened, branchName));
  return {
    allBranches: current.allBranches,
    app: { ...reopened.app, ...reapplyRow(opened.app, current.app) },
    branches: reopened.branches.map((row) => ({
      ...row,
      ...reapplyRow(rowOf(opened, row.branchName), rowOf(current, row.branchName)),
    })),
    deletedBranches: [...current.deletedBranches, ...deletedBranches],
  };
}

/**
 * The settings that were changed elsewhere since the form was `firstOpened` and that the next save
 * replaces, such as "main: Publicly viewable".
 */
export function replacedAccess(
  draft: AccessDraft,
  stored: AccessControl,
  firstOpened: AccessDraft,
): string[] {
  const describe = (name: string, restricted: boolean) =>
    `${name}: ${restricted ? RESTRICTED_SETTING : PUBLIC_SETTING}`;
  const openedByName = new Map(firstOpened.branches.map((row) => [row.branchName, row]));
  const editedNames = new Set(changedAccessRows(draft, stored).map((row) => row.branchName));
  const branches = stored.branches
    .filter(({ branchName }) => draft.allBranches || editedNames.has(branchName))
    .filter(({ branchName, restricted, hasCredentials }) => {
      const row = openedByName.get(branchName);
      return row?.restricted !== restricted || row.hasCredentials !== hasCredentials;
    })
    .map((branch) => describe(branch.branchName, branch.restricted));
  const isTurnedOnForAll = stored.allBranches && !firstOpened.allBranches;
  return isTurnedOnForAll ? [describe(ALL_BRANCHES_LABEL, true), ...branches] : branches;
}
