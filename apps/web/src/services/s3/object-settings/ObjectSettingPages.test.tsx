import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody } from '../../../test/test-utils';
import { createObject, OBJECT_KEY, OBJECT_ROUTE } from '../object-test-data';
import {
  createPermissions,
  OWNER_ONLY_ACL,
  PERMISSIONS_ROUTE,
} from '../permissions/permissions-test-data';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { type ObjectSettingId, s3Paths } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { AccessControlList, ObjectDetail } from '../s3-types';
import { EditLegalHoldPage } from './EditLegalHoldPage';
import { EditObjectAclPage } from './EditObjectAclPage';
import { EditRetentionPage } from './EditRetentionPage';
import { RenameObjectPage } from './RenameObjectPage';

const NO_CONTENT: MockRoute = { status: 204 };
const VERSION_QUERY = '?key=docs%2Fhello.txt&versionId=v1';

function setup(
  settingId: ObjectSettingId,
  page: ReactElement,
  routes: Record<string, MockRoute>,
  object: Partial<ObjectDetail> = {},
  versionId?: string,
) {
  const detailRoute = versionId ? `${OBJECT_ROUTE}&versionId=${versionId}` : OBJECT_ROUTE;
  const api = mockS3Api({
    ...bucketRoute('demo'),
    [detailRoute]: { body: { object: createObject(object) } },
    ...routes,
  });
  renderSettingsRoute(s3Paths.objectSetting('demo', settingId, { key: OBJECT_KEY, versionId }), [
    { path: s3Paths.objectSettingPattern(settingId), element: page },
    { path: s3Paths.objectPattern, element: <LocationProbe /> },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
  return { api, user: userEvent.setup() };
}

async function expectLocation(path: string): Promise<void> {
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(path));
}

describe('RenameObjectPage', () => {
  const ROUTE = 'POST /api/s3/buckets/demo/object-actions/rename';

  it('should refuse a slash, then rename and return to the folder', async () => {
    const { api, user } = setup('rename', <RenameObjectPage />, {
      [ROUTE]: { body: { key: 'docs/new.txt' } },
    });
    const name = await screen.findByRole('textbox', { name: /New object name/ });
    await user.clear(name);
    await user.type(name, 'a/b');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(api.requestsTo(ROUTE)).toHaveLength(0);

    await user.clear(name);
    await user.type(name, 'new.txt');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await expectLocation('/s3/buckets/demo?prefix=docs%2F');
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ key: OBJECT_KEY, newName: 'new.txt' });
    // The old key is gone, so its page data must not be fetched again
    expect(api.requestsTo(OBJECT_ROUTE)).toHaveLength(1);
  });

  it('should show why the name was refused until the name changes', async () => {
    const { user } = setup('rename', <RenameObjectPage />, {
      [ROUTE]: {
        status: 409,
        body: errorBody('ObjectAlreadyExists', 'docs/new.txt already exists.'),
      },
    });
    const name = await screen.findByRole('textbox', { name: /New object name/ });
    await user.type(name, '.bak');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('docs/new.txt already exists.')).toBeInTheDocument();
    await user.type(name, '2');

    expect(screen.queryByText('docs/new.txt already exists.')).not.toBeInTheDocument();
  });
});

describe('EditObjectAclPage', () => {
  const ROUTE = `PUT /api/s3/buckets/demo/object/acl${VERSION_QUERY}`;

  it('should save a public grant of a version once it is acknowledged', async () => {
    const { api, user } = setup(
      'acl',
      <EditObjectAclPage />,
      {
        [PERMISSIONS_ROUTE]: {
          body: createPermissions({ ownership: { status: 'ok', value: 'ObjectWriter' } }),
        },
        [`GET /api/s3/buckets/demo/object/acl${VERSION_QUERY}`]: { body: { acl: OWNER_ONLY_ACL } },
        [ROUTE]: NO_CONTENT,
      },
      {},
      'v1',
    );
    await user.click(await screen.findByRole('checkbox', { name: /Everyone.*: Object Read/ }));
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /I understand the effects/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await expectLocation(`/s3/buckets/demo/object?prefix=docs%2Fhello.txt&versionId=v1`);
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
      grants: [
        ...OWNER_ONLY_ACL.grants,
        { grantee: 'everyone', canonicalId: null, permissions: ['READ'] },
      ],
      loaded: OWNER_ONLY_ACL,
    });
  });

  it('should name the stored grants when the list was changed elsewhere', async () => {
    const accountId = 'a'.repeat(64);
    const changedAcl: AccessControlList = {
      ownerId: 'owner-id',
      grants: [
        { grantee: 'account', canonicalId: accountId, permissions: ['READ', 'READ_ACP'] },
        { grantee: 'authenticated-users', canonicalId: null, permissions: ['READ'] },
      ],
    };
    const { api, user } = setup(
      'acl',
      <EditObjectAclPage />,
      {
        [PERMISSIONS_ROUTE]: {
          body: createPermissions({ ownership: { status: 'ok', value: 'ObjectWriter' } }),
        },
        ...changedElsewhere({
          read: `GET /api/s3/buckets/demo/object/acl${VERSION_QUERY}`,
          save: ROUTE,
          before: { acl: OWNER_ONLY_ACL },
          after: { acl: changedAcl },
        }),
      },
      {},
      'v1',
    );
    await user.click(await screen.findByRole('checkbox', { name: /Everyone.*: Object ACL Read/ }));
    await user.click(screen.getByRole('checkbox', { name: /I understand the effects/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText(/changed since you opened/);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Authenticated users group (anyone with an AWS account): Object Read',
      `Canonical ID ${accountId}: Object Read; Object ACL Read`,
    ]);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await expectLocation(`/s3/buckets/demo/object?prefix=docs%2Fhello.txt&versionId=v1`);
    expect(api.requestsTo(ROUTE)[1]?.body).toMatchObject({ loaded: changedAcl });
  });
});

describe('EditLegalHoldPage', () => {
  it('should send nothing when the legal hold was not changed', async () => {
    const route = 'PUT /api/s3/buckets/demo/object/legal-hold?key=docs%2Fhello.txt';
    const { api, user } = setup('legalhold', <EditLegalHoldPage />, { [route]: NO_CONTENT });

    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    await expectLocation('/s3/buckets/demo/object?prefix=docs%2Fhello.txt');
    expect(api.requestsTo(route)).toHaveLength(0);
  });

  it('should turn the legal hold on', async () => {
    const route = 'PUT /api/s3/buckets/demo/object/legal-hold?key=docs%2Fhello.txt';
    const { api, user } = setup('legalhold', <EditLegalHoldPage />, { [route]: NO_CONTENT });

    await user.click(await screen.findByRole('radio', { name: 'Enable' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await expectLocation('/s3/buckets/demo/object?prefix=docs%2Fhello.txt');
    expect(api.requestsTo(route)[0]?.body).toEqual({ enabled: true });
  });
});

describe('EditRetentionPage', () => {
  const ROUTE = 'PUT /api/s3/buckets/demo/object/retention?key=docs%2Fhello.txt';

  const originalTimeZone = process.env.TZ;

  beforeEach(() => {
    // East of UTC, where the end of a day in UTC already falls on the next day
    process.env.TZ = 'Asia/Tokyo';
  });

  afterEach(() => {
    process.env.TZ = originalTimeZone;
  });

  it('should ask for a future date and keep the object until the end of that local day', async () => {
    const { api, user } = setup('retention', <EditRetentionPage />, { [ROUTE]: NO_CONTENT });
    await user.click(await screen.findByRole('radio', { name: 'Enable' }));
    const date = screen.getByRole('textbox', { name: /Retain until date/ });
    await user.type(date, '2020/01/01');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(/must be in the future/)).toBeInTheDocument();

    await user.clear(date);
    await user.type(date, '2099/01/01');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await expectLocation('/s3/buckets/demo/object');
    expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
      retention: { mode: 'GOVERNANCE', retainUntil: '2099-01-01T14:59:59.000Z' },
      bypassGovernance: false,
      loaded: null,
    });
  });

  it('should keep the chosen date when the retention was changed elsewhere', async () => {
    const opened = { mode: 'GOVERNANCE', retainUntil: '2099-01-01T00:00:00.000Z' } as const;
    const changed = { mode: 'COMPLIANCE', retainUntil: '2100-01-01T00:00:00.000Z' } as const;
    const routes = changedElsewhere({
      read: OBJECT_ROUTE,
      save: ROUTE,
      before: { object: createObject({ retention: opened }) },
      after: { object: createObject({ retention: changed }) },
    });
    const { api, user } = setup(
      'retention',
      <EditRetentionPage />,
      routes as Record<string, MockRoute>,
    );
    const date = await screen.findByRole('textbox', { name: /Retain until date/ });
    await user.clear(date);
    await user.type(date, '2101/01/01');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/changed since you opened/)).toBeInTheDocument();
    expect(date).toHaveValue('2101/01/01');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await expectLocation('/s3/buckets/demo/object');
    const retention = { mode: 'GOVERNANCE', retainUntil: '2101-01-01T14:59:59.000Z' };
    expect(api.requestsTo(ROUTE).map(({ body }) => body)).toEqual([
      { retention, bypassGovernance: true, loaded: opened },
      // S3 refuses to shorten or weaken a compliance retention, whoever asks
      { retention, bypassGovernance: false, loaded: changed },
    ]);
  });

  it('should keep the stored time when only the mode changes', async () => {
    const retention = { mode: 'GOVERNANCE', retainUntil: '2099-01-01T05:30:00.000Z' } as const;
    const { api, user } = setup(
      'retention',
      <EditRetentionPage />,
      { [ROUTE]: NO_CONTENT },
      { retention },
    );
    await user.click(await screen.findByRole('radio', { name: /Compliance/ }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await expectLocation('/s3/buckets/demo/object');
    expect(api.requestsTo(ROUTE)[0]?.body).toMatchObject({
      retention: { mode: 'COMPLIANCE', retainUntil: retention.retainUntil },
    });
  });

  it('should bypass governance mode to remove a retention', async () => {
    const { api, user } = setup(
      'retention',
      <EditRetentionPage />,
      { [ROUTE]: NO_CONTENT },
      { retention: { mode: 'GOVERNANCE', retainUntil: '2099-01-01T00:00:00.000Z' } },
    );

    await user.click(await screen.findByRole('radio', { name: 'Disable' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
        retention: null,
        bypassGovernance: true,
        loaded: { mode: 'GOVERNANCE', retainUntil: '2099-01-01T00:00:00.000Z' },
      }),
    );
  });
});
