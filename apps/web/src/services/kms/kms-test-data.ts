import { screen, within } from '@testing-library/react';

import type { KeyDetail, KeyRotation, KeySummary } from './kms-types';

export const CUSTOMER_KEY_ID = '1234abcd-12ab-34cd-56ef-1234567890ab';
export const SECOND_KEY_ID = '5678efab-56ef-78ab-90cd-5678901234ef';
export const AWS_KEY_ID = '0987dcba-09fe-87dc-65ba-ab0987654321';

export const ROOT_ONLY_POLICY =
  '{\n  "Version" : "2012-10-17",\n  "Id" : "key-default-1",\n  "Statement" : [ {\n    "Sid" : "Enable IAM User Permissions",\n    "Effect" : "Allow",\n    "Principal" : {\n      "AWS" : "arn:aws:iam::000000000000:root"\n    },\n    "Action" : "kms:*",\n    "Resource" : "*"\n  } ]\n}';

export function createKey(keyId: string, overrides: Partial<KeySummary> = {}): KeySummary {
  return {
    keyId,
    arn: `arn:aws:kms:us-east-1:000000000000:key/${keyId}`,
    aliases: [],
    keyState: 'Enabled',
    keyManager: 'CUSTOMER',
    keySpec: 'SYMMETRIC_DEFAULT',
    keyUsage: 'ENCRYPT_DECRYPT',
    origin: 'AWS_KMS',
    description: '',
    creationDate: '2026-11-21T10:00:00.000Z',
    deletionDate: null,
    multiRegion: false,
    currentKeyMaterialId: 'a'.repeat(64),
    encryptionAlgorithms: ['SYMMETRIC_DEFAULT'],
    signingAlgorithms: [],
    macAlgorithms: [],
    keyAgreementAlgorithms: [],
    encapsulationAlgorithms: [],
    expirationModel: null,
    validTo: null,
    ...overrides,
  };
}

export function createKeyDetail(keyId: string, overrides: Partial<KeyDetail> = {}): KeyDetail {
  return { ...createKey(keyId), lastUsed: null, ...overrides };
}

export function createRotation(overrides: Partial<KeyRotation> = {}): KeyRotation {
  return {
    enabled: false,
    periodInDays: null,
    nextRotationDate: null,
    onDemandRotationStartDate: null,
    rotations: [],
    ...overrides,
  };
}

export const kmsApiUrls = {
  customerKeys: '/api/kms/keys?manager=customer',
  awsKeys: '/api/kms/keys?manager=aws',
  keys: '/api/kms/keys',
  key: (keyId: string, suffix = '') => `/api/kms/keys/${keyId}${suffix}`,
  alias: (alias: string) => `/api/kms/aliases/${encodeURIComponent(alias)}`,
};

export const iamUsers = [{ userName: 'app', arn: 'arn:aws:iam::000000000000:user/app', path: '/' }];
export const iamRoles = [
  { roleName: 'admin', arn: 'arn:aws:iam::000000000000:role/admin', path: '/' },
];

/**
 * The content of the key page's selected tab. Cloudscape renders every tab panel, and the
 * General configuration has an Edit of its own.
 */
export function activeTabPanel() {
  const panelId = screen.getByRole('tab', { selected: true }).getAttribute('aria-controls');
  const panel = panelId ? document.getElementById(panelId) : null;
  if (!panel) throw new Error('The selected tab has no panel.');
  return within(panel);
}
