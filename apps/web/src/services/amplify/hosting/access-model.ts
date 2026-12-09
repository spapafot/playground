import type { AccessControl, AccessControlInput, AccessSettingInput } from './hosting-types';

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
}

export interface AccessRowErrors {
  username?: string;
  password?: string;
}

export function accessDraft(accessControl: AccessControl): AccessDraft {
  return {
    allBranches: accessControl.allBranches,
    app: {
      branchName: 'All branches',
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

export function accessInput(draft: AccessDraft): AccessControlInput {
  if (draft.allBranches) {
    return { allBranches: true, setting: settingInput(draft.app) };
  }
  return {
    allBranches: false,
    branches: draft.branches.map((row) => ({ branchName: row.branchName, ...settingInput(row) })),
  };
}
