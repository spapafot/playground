import type { FunctionDetail } from '../lambda-types';

const LATEST_VERSION = '$LATEST';
const TENANT_ID_PATTERN = /^[a-zA-Z0-9._:/=+@ -]{1,256}$/;

/** Why the function cannot run at all in the version on screen; undefined when it can. */
export function notInvocableReason(detail: FunctionDetail): string | undefined {
  return detail.capacityProviderArn && detail.version === LATEST_VERSION
    ? 'Publish a version and test that version: only published versions run on a capacity provider.'
    : undefined;
}

export function needsTenantId(detail: FunctionDetail): boolean {
  return detail.tenantIsolationMode === 'PER_TENANT';
}

export function validateTenantId(tenantId: string): string | undefined {
  return TENANT_ID_PATTERN.test(tenantId)
    ? undefined
    : 'Enter a tenant ID of 1 to 256 letters, numbers, spaces and the characters . _ : / = + - @.';
}

/** The code editor has no field for a tenant ID, so it leaves those tests to the Test tab. */
export function editorTestBlockedReason(detail: FunctionDetail): string | undefined {
  return (
    notInvocableReason(detail) ??
    (needsTenantId(detail)
      ? 'Use the Test tab: this function needs a tenant ID for each invocation.'
      : undefined)
  );
}
