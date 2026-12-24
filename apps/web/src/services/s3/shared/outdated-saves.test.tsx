import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { AccessPointDetail } from '../access-points/access-points-types';
import type { DirectoryBucketDetail } from '../directory-buckets/directory-buckets-queries';
import type { DirectoryLifecycleRule } from '../directory-buckets/lifecycle-rule-form';
import type { FileSystemDetail, StoredSynchronization } from '../file-systems/file-systems-types';
import type { ReplicationConfiguration } from '../table-buckets/table-buckets-types';
import * as tables from '../table-buckets/table-test-fixtures';
import * as vectors from '../vector-buckets/vector-test-fixtures';

const API = '/api/s3';
const OPENED_POLICY = policyOf('Opened');
const CHANGED_POLICY = policyOf('ChangedElsewhere');
const EDITED_POLICY = policyOf('Edited');

const DIRECTORY_BUCKET: DirectoryBucketDetail = {
  name: 'demo--use1-az4--x-s3',
  arn: 'arn:aws:s3express:us-east-1:000000000000:bucket/demo--use1-az4--x-s3',
  region: 'us-east-1',
  availabilityZoneId: 'use1-az4',
  creationDate: null,
  encryption: { type: 'aws:kms', kmsKeyId: 'alias/opened' },
  policy: null,
  tags: {},
};
const DIRECTORY_PATH = `${API}/directory-buckets/${DIRECTORY_BUCKET.name}`;

const ACCESS_POINT: AccessPointDetail = {
  name: 'demo--use1-az4--xa-s3',
  bucket: DIRECTORY_BUCKET.name,
  bucketAccountId: '000000000000',
  networkOrigin: 'Internet',
  vpcId: null,
  alias: null,
  arn: 'arn:aws:s3express:us-east-1:000000000000:accesspoint/demo--use1-az4--xa-s3',
  creationDate: null,
  publicAccessBlock: {
    blockPublicAcls: true,
    ignorePublicAcls: true,
    blockPublicPolicy: true,
    restrictPublicBuckets: true,
  },
  policy: OPENED_POLICY,
  isPolicyPublic: false,
  tags: {},
  bucketType: 'directory',
  scope: { prefixes: ['opened/*'], permissions: [] },
};
const ACCESS_POINT_PATH = `${API}/access-points/${ACCESS_POINT.name}`;
const ACCESS_POINT_PAGE = `/s3/directory-ap/${ACCESS_POINT.name}`;

const SYNCHRONIZATION: StoredSynchronization = {
  importRules: [{ prefix: '', trigger: 'ON_FILE_ACCESS', sizeLessThan: 1024 }],
  expirationDays: 30,
  version: 1,
};
const FILE_SYSTEM: FileSystemDetail = {
  id: 'fs-11111111111111111',
  arn: 'arn:aws:s3files:us-east-1:000000000000:file-system/fs-11111111111111111',
  name: 'shared',
  bucketName: 'demo',
  prefix: '',
  status: 'available',
  statusMessage: null,
  creationDate: null,
  roleArn: 'arn:aws:iam::000000000000:role/files',
  kmsKeyId: null,
  policy: null,
  synchronization: SYNCHRONIZATION,
  tags: {},
};
const FILE_SYSTEM_PATH = `${API}/file-systems/${FILE_SYSTEM.id}`;

const REPLICATION: ReplicationConfiguration = {
  roleArn: 'arn:aws:iam::000000000000:role/opened',
  destinations: [
    { bucketArn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/copy', publishMetrics: false },
  ],
  versionToken: 'v1',
};
const LOGGING = { targetBucket: 'logs', targetPrefix: 'a/', partitionDateSource: 'EventTime' };
const RULE: DirectoryLifecycleRule = {
  id: 'logs',
  isEnabled: true,
  prefix: 'logs/',
  objectSizeGreaterThan: null,
  objectSizeLessThan: null,
  expirationDays: 7,
  abortIncompleteUploadDays: null,
};

const EXPORT = { format: 'CSV', bucketName: 'reports', prefix: 'opened', encryption: 'none' };
const TABLE_DASHBOARD_SETTINGS = {
  isEnabled: true,
  scope: { mode: 'all', tableBuckets: [] },
  metricCategories: [],
  isCloudWatchPublished: false,
  metricsExport: EXPORT,
  tableExport: { encryption: 'SSE-S3' },
};
const DASHBOARD_SETTINGS = {
  ...TABLE_DASHBOARD_SETTINGS,
  scope: { mode: 'all', buckets: [] },
  prefixAggregation: null,
  storageLensGroups: null,
  expandedPrefixesExport: null,
};
const GROUP_FILTER = {
  operator: 'or',
  prefixes: ['logs/'],
  suffixes: [],
  tags: [],
  objectAge: { min: 30, max: 90 },
  objectSize: null,
};

function policyOf(sid: string): string {
  return JSON.stringify({ Version: '2012-10-17', Statement: [{ Sid: sid }] });
}

async function retype(user: UserEvent, field: HTMLElement, text: string): Promise<void> {
  await user.clear(field);
  await user.type(field, text);
}

interface OutdatedSave {
  setting: string;
  page: string;
  /** The name of the button that opens the dialog, for a setting that has no own page. */
  openButton?: string;
  /** Which one of the buttons with this name, when it is not the first. */
  openButtonIndex?: number;
  /** The route that reads the setting. */
  read: string;
  /** The path of the route that saves it. */
  save: string;
  /** The answer of the read route with one state of the setting. */
  answer: (state: never) => unknown;
  before: unknown;
  after: unknown;
  /** The field that the user changes. */
  field: (form: HTMLElement) => HTMLElement;
  typed: string;
  /** The body of the save, without the loaded state. */
  edited: object;
  title: string;
}

const SAVES: OutdatedSave[] = [
  {
    setting: 'an access point policy',
    page: `${ACCESS_POINT_PAGE}/policy/edit`,
    read: ACCESS_POINT_PATH,
    save: `${ACCESS_POINT_PATH}/policy`,
    answer: (policy: string) => ({ accessPoint: { ...ACCESS_POINT, policy } }),
    before: OPENED_POLICY,
    after: CHANGED_POLICY,
    field: (form) => within(form).getByRole('textbox', { name: /policy/i }),
    typed: EDITED_POLICY,
    edited: { policy: EDITED_POLICY },
    title: 'The access point policy changed since you opened this page',
  },
  {
    setting: 'an access point scope',
    page: `${ACCESS_POINT_PAGE}/scope/edit`,
    read: ACCESS_POINT_PATH,
    save: `${ACCESS_POINT_PATH}/scope`,
    answer: (scope: object) => ({ accessPoint: { ...ACCESS_POINT, scope } }),
    before: { prefixes: ['opened/*'], permissions: [] },
    after: { prefixes: ['elsewhere/*'], permissions: ['GetObject'] },
    field: (form) => within(form).getByRole('textbox', { name: 'Prefix 1' }),
    typed: 'typed/*',
    edited: { prefixes: ['typed/*'], permissions: [] },
    title: 'The access point scope changed since you opened this page',
  },
  {
    setting: 'the encryption of a directory bucket',
    page: `/s3/directory-buckets/${DIRECTORY_BUCKET.name}?tab=properties`,
    openButton: 'Edit',
    read: DIRECTORY_PATH,
    save: `${DIRECTORY_PATH}/encryption`,
    answer: (encryption: object) => ({ bucket: { ...DIRECTORY_BUCKET, encryption } }),
    before: { type: 'aws:kms', kmsKeyId: 'alias/opened' },
    after: { type: 'AES256', kmsKeyId: null },
    field: (form) => within(form).getByRole('combobox'),
    typed: 'alias/typed',
    edited: { type: 'aws:kms', kmsKeyId: 'alias/typed' },
    title: 'The default encryption changed since you opened this page',
  },
  {
    setting: 'a lifecycle rule of a directory bucket',
    page: `/s3/directory-buckets/${DIRECTORY_BUCKET.name}/lifecycle/logs/edit`,
    read: `${DIRECTORY_PATH}/lifecycle`,
    save: `${DIRECTORY_PATH}/lifecycle`,
    answer: (rules: object[]) => ({ rules }),
    before: [RULE],
    after: [{ ...RULE, isEnabled: false }],
    field: (form) => within(form).getByRole('spinbutton', { name: 'Days after object creation' }),
    typed: '30',
    edited: { rules: [{ ...RULE, expirationDays: 30 }] },
    title: 'The lifecycle rule changed since you opened this page',
  },
  {
    setting: 'the file removal of a table bucket',
    page: '/s3/table-buckets/analytics?tab=maintenance',
    openButton: 'Edit',
    read: tables.BUCKET_PATH,
    save: `${tables.BUCKET_PATH}/file-removal`,
    answer: (fileRemoval: object) => ({ bucket: { ...tables.BUCKET, fileRemoval } }),
    before: { isEnabled: true, unreferencedDays: 3, nonCurrentDays: 10 },
    after: { isEnabled: true, unreferencedDays: 3, nonCurrentDays: 90 },
    field: (form) => within(form).getByRole('spinbutton', { name: 'Unreferenced files (days)' }),
    typed: '5',
    edited: { isEnabled: true, unreferencedDays: 5, nonCurrentDays: 10 },
    title: 'Unreferenced file removal changed since you opened this page',
  },
  {
    setting: 'the compaction of a table',
    page: '/s3/table-buckets/analytics/tables/sales/orders?tab=maintenance',
    openButton: 'Edit',
    read: tables.TABLE_PATH,
    save: `${tables.TABLE_PATH}/compaction`,
    answer: (compaction: object) => ({ table: { ...tables.TABLE, compaction } }),
    before: { isEnabled: true, targetFileSizeMB: 512, strategy: 'auto' },
    after: { isEnabled: true, targetFileSizeMB: 512, strategy: 'sort' },
    field: (form) => within(form).getByRole('spinbutton'),
    typed: '128',
    edited: { isEnabled: true, targetFileSizeMB: 128, strategy: 'auto' },
    title: 'Compaction changed since you opened this page',
  },
  {
    setting: 'the snapshots of a table',
    page: '/s3/table-buckets/analytics/tables/sales/orders?tab=maintenance',
    openButton: 'Edit',
    openButtonIndex: 1,
    read: tables.TABLE_PATH,
    save: `${tables.TABLE_PATH}/snapshots`,
    answer: (snapshots: object) => ({ table: { ...tables.TABLE, snapshots } }),
    before: { isEnabled: true, minSnapshotsToKeep: 1, maxSnapshotAgeHours: 120 },
    after: { isEnabled: false, minSnapshotsToKeep: 1, maxSnapshotAgeHours: 120 },
    field: (form) => within(form).getByRole('spinbutton', { name: 'Minimum snapshots to keep' }),
    typed: '4',
    edited: { isEnabled: true, minSnapshotsToKeep: 4, maxSnapshotAgeHours: 120 },
    title: 'Snapshot management changed since you opened this page',
  },
  {
    setting: 'the replication of a table bucket',
    page: '/s3/table-buckets/analytics?tab=management',
    openButton: 'Edit',
    read: `${tables.BUCKET_PATH}/replication`,
    save: `${tables.BUCKET_PATH}/replication`,
    answer: (replication: object | null) => ({ replication }),
    before: REPLICATION,
    after: null,
    field: (form) => within(form).getByRole('textbox', { name: 'IAM role ARN' }),
    typed: 'arn:aws:iam::000000000000:role/typed',
    edited: {
      roleArn: 'arn:aws:iam::000000000000:role/typed',
      destinations: REPLICATION.destinations,
    },
    title: 'The replication configuration changed since you opened this page',
  },
  {
    setting: 'the logging of a vector bucket',
    page: '/s3/vector-buckets/media?tab=properties',
    openButton: 'Edit server access logging',
    read: vectors.BUCKET_PATH,
    save: `${vectors.BUCKET_PATH}/logging`,
    answer: (logging: object) => ({ bucket: { ...vectors.BUCKET, logging } }),
    before: LOGGING,
    after: { ...LOGGING, targetBucket: 'elsewhere' },
    field: (form) => within(form).getByRole('textbox'),
    typed: 'typed/',
    edited: { logging: { ...LOGGING, targetPrefix: 'typed/' } },
    title: 'Server access logging changed since you opened this page',
  },
  {
    setting: 'the synchronization of a file system',
    page: `/s3/file-systems/${FILE_SYSTEM.id}?tab=synchronization`,
    openButton: 'Edit',
    read: FILE_SYSTEM_PATH,
    save: `${FILE_SYSTEM_PATH}/synchronization`,
    answer: (synchronization: object) => ({ fileSystem: { ...FILE_SYSTEM, synchronization } }),
    before: SYNCHRONIZATION,
    after: { ...SYNCHRONIZATION, importRules: [], version: 2 },
    field: (form) => within(form).getByRole('spinbutton', { name: 'Days after last access' }),
    typed: '7',
    edited: { importRules: SYNCHRONIZATION.importRules, expirationDays: 7 },
    title: 'The synchronization changed since you opened this page',
  },
  {
    setting: 'a Storage Lens dashboard with two destinations',
    page: '/s3/lens/dashboard/costs/edit',
    read: `${API}/storage-lens/costs`,
    save: `${API}/storage-lens/costs`,
    answer: (settings: object) => ({
      dashboard: { name: 'costs', arn: 'arn:aws:s3:::lens/costs', settings, tags: {} },
    }),
    before: DASHBOARD_SETTINGS,
    after: { ...DASHBOARD_SETTINGS, isEnabled: false },
    field: (form) => within(form).getByRole('textbox', { name: /^Destination prefix/ }),
    typed: 'typed',
    edited: { settings: { ...DASHBOARD_SETTINGS, metricsExport: { ...EXPORT, prefix: 'typed' } } },
    title: 'The dashboard changed since you opened this page',
  },
  {
    setting: 'a Storage Lens dashboard of table buckets',
    page: '/s3/lens/tables/dashboard/tables/edit',
    read: `${API}/storage-lens-tables/tables`,
    save: `${API}/storage-lens-tables/tables`,
    answer: (settings: object) => ({
      dashboard: { name: 'tables', arn: 'arn:aws:s3tables:::lens/tables', settings, tags: {} },
    }),
    before: TABLE_DASHBOARD_SETTINGS,
    after: { ...TABLE_DASHBOARD_SETTINGS, metricCategories: ['activity'] },
    field: (form) => within(form).getByRole('textbox', { name: /^Destination prefix/ }),
    typed: 'typed',
    edited: {
      settings: { ...TABLE_DASHBOARD_SETTINGS, metricsExport: { ...EXPORT, prefix: 'typed' } },
    },
    title: 'The dashboard changed since you opened this page',
  },
  {
    setting: 'a Storage Lens group',
    page: '/s3/lens-groups/group/logs/edit',
    read: `${API}/storage-lens-groups/logs`,
    save: `${API}/storage-lens-groups/logs`,
    answer: (filter: object) => ({
      group: { name: 'logs', arn: 'arn:aws:s3:::storage-lens-group/logs', filter, tags: {} },
    }),
    before: GROUP_FILTER,
    after: { ...GROUP_FILTER, suffixes: ['.png'] },
    field: (form) => within(form).getByRole('spinbutton', { name: /minimum/i }),
    typed: '60',
    edited: { filter: { ...GROUP_FILTER, objectAge: { min: 60, max: 90 } } },
    title: 'The Storage Lens group changed since you opened this page',
  },
];

/** What the pages read beside the setting. */
const OTHER_ROUTES = {
  '/api/s3/buckets': { body: { buckets: [] } },
  [DIRECTORY_PATH]: { body: { bucket: DIRECTORY_BUCKET } },
  [tables.BUCKET_PATH]: { body: { bucket: tables.BUCKET } },
  [tables.LIST_PATH]: { body: { buckets: [tables.BUCKET] } },
};

async function openDialog(user: UserEvent, { openButton, openButtonIndex = 0 }: OutdatedSave) {
  const buttons = await screen.findAllByRole('button', { name: openButton });
  await user.click(buttons[openButtonIndex]!);
  return screen.findByRole('dialog');
}

async function openForm(user: UserEvent, outdatedSave: OutdatedSave) {
  renderApp(outdatedSave.page);
  const form = outdatedSave.openButton ? await openDialog(user, outdatedSave) : document.body;
  await waitFor(() => expect(outdatedSave.field(form)).toBeInTheDocument());
  return form;
}

describe.each(SAVES)('Editing $setting', (outdatedSave) => {
  const { read, save, before, after, field, typed, edited, title } = outdatedSave;
  const answer = outdatedSave.answer as (state: unknown) => unknown;

  it('should keep what was typed after a change made elsewhere and save it the second time', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...OTHER_ROUTES,
      ...changedElsewhere({
        read: `GET ${read}`,
        save: `PUT ${save}`,
        before: answer(before),
        after: answer(after),
      }),
    });
    const form = await openForm(user, outdatedSave);
    if (typed.startsWith('{')) fireEvent.change(field(form), { target: { value: typed } });
    else await retype(user, field(form), typed);

    await user.click(within(form).getByRole('button', { name: 'Save changes' }));
    expect(await within(form).findByText(title)).toBeInTheDocument();
    expect(field(form)).toHaveValue(field(form).matches('[type=number]') ? Number(typed) : typed);
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/^Successfully/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', save)).toEqual([
      { ...edited, loaded: before },
      { ...edited, loaded: after },
    ]);
  });

  it('should send nothing when nothing was changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...OTHER_ROUTES, [`GET ${read}`]: { body: answer(before) } });
    const form = await openForm(user, outdatedSave);

    await user.click(within(form).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument(),
    );
    expect(getRequestBodies(fetchMock, 'PUT', save)).toEqual([]);
  });
});

describe.each(SAVES.filter(({ openButton }) => openButton))(
  'The dialog of $setting',
  (outdatedSave) => {
    const { read, save, before, field, typed } = outdatedSave;
    const answer = outdatedSave.answer as (state: unknown) => unknown;

    it('should open again without the error of the last try', async () => {
      const user = userEvent.setup();
      mockApi({
        ...OTHER_ROUTES,
        [`GET ${read}`]: { body: answer(before) },
        [`PUT ${save}`]: { status: 400, body: errorBody('InvalidRequest', 'The value is wrong.') },
      });
      const form = await openForm(user, outdatedSave);
      await retype(user, field(form), typed);
      await user.click(within(form).getByRole('button', { name: 'Save changes' }));
      await within(form).findByText('The value is wrong.');

      await user.click(within(form).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      const reopened = await openDialog(user, outdatedSave);

      await waitFor(() => expect(field(reopened)).toBeInTheDocument());
      expect(within(reopened).queryByText('The value is wrong.')).not.toBeInTheDocument();
    });
  },
);
