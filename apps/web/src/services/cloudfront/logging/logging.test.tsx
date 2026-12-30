import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  type MockApiRequest,
  renderApp,
} from '../../../test/test-utils';
import {
  DISTRIBUTION_API,
  DISTRIBUTION_PATH,
  mockChangedElsewhere,
  mockCloudFront,
  sampleDistribution,
} from '../cloudfront-test-data';
import type { LegacyLogging, LogDelivery } from '../cloudfront-types';
import { DEFAULT_LOG_FIELDS } from './log-format';

const DELIVERIES = `${DISTRIBUTION_API}/log-deliveries`;
const LEGACY = `${DISTRIBUTION_API}/legacy-logging`;
const TAB = `${DISTRIBUTION_PATH}?tab=logging`;

const delivery: LogDelivery = {
  id: 'd1',
  kind: 'S3',
  destinationArn: 'arn:aws:s3:::shop-logs/site',
  outputFormat: 'w3c',
  foreignDestinationName: null,
  fields: ['date', 'time', 'c-ip'],
  fieldDelimiter: '\t',
  suffixPath: '{yyyy}/',
  isHiveCompatible: false,
};
const settings = {
  fields: delivery.fields,
  fieldDelimiter: '\t',
  suffixPath: '{yyyy}/',
  isHiveCompatible: false,
};
const toLogGroup: LogDelivery = {
  ...delivery,
  id: 'd2',
  kind: 'CWL',
  destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:/shop/access',
  outputFormat: null,
  foreignDestinationName: 'to-the-log-group',
  fields: [],
  suffixPath: '',
};
const legacyOn: LegacyLogging = {
  isEnabled: true,
  bucket: 'old-logs.s3.amazonaws.com',
  prefix: 'shop/',
  includesCookies: true,
};
const withLegacy = { ...sampleDistribution, legacyLogging: legacyOn };

const logDeliveries = (...entries: LogDelivery[]) => ({
  [DELIVERIES]: { body: { logDeliveries: entries } },
});
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const field = (name: RegExp) => screen.getByRole('textbox', { name });
const rowOf = async (name: string) => (await screen.findByRole('link', { name })).closest('tr')!;

async function choose(name: RegExp, option: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

async function openMenu(menu: string, item: string): Promise<void> {
  await press(menu);
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
}

async function valueOf(label: string) {
  return (await screen.findByText(label)).closest('dt')?.nextElementSibling;
}

describe('the logging of a distribution', () => {
  it('should list every destination, with the legacy one last', async () => {
    mockCloudFront(logDeliveries(delivery, toLogGroup), withLegacy);
    renderApp(TAB);

    expect(await rowOf('shop-logs/site')).toHaveTextContent('Amazon S33 fields{yyyy}/W3C');
    expect(await rowOf('/shop/access')).toHaveTextContent('CloudWatch LogsDefault--');
    expect(await rowOf('old-logs/shop/')).toHaveTextContent('Amazon S3 (Legacy)--W3C');
    expect(screen.getAllByRole('row').at(-1)).toHaveTextContent('Legacy');
  });

  it('should only delete a destination that is no bucket', async () => {
    const fetchMock = mockCloudFront({
      ...logDeliveries(toLogGroup),
      [`DELETE ${DELIVERIES}/d2`]: { status: 204 },
    });
    renderApp(TAB);
    await userEvent.click(within(await rowOf('/shop/access')).getByRole('radio'));

    await press('Manage');
    expect(await screen.findByRole('menuitem', { name: /^Edit/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByText(/stay where they are/)).toHaveTextContent(
      'The delivery destination to-the-log-group in CloudWatch Logs, which was not made here, is deleted too unless another delivery uses it.',
    );
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    expect(
      await screen.findByText('Log destination /shop/access was deleted.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${DELIVERIES}/d2`)).toHaveLength(1);
  });

  it('should turn the legacy logging off and keep the choice about cookies', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${LEGACY}`]: { status: 204 } }, withLegacy);
    renderApp(TAB);
    await userEvent.click(within(await rowOf('old-logs/shop/')).getByRole('radio'));

    await openMenu('Manage', 'Delete');
    await userEvent.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', LEGACY)).toEqual([
      { isEnabled: false, bucket: '', prefix: '', includesCookies: true, loaded: legacyOn },
    ]);
  });

  it('should say on the first tab whether any logs are written', async () => {
    mockCloudFront(logDeliveries(delivery));
    const { unmount } = renderApp(DISTRIBUTION_PATH);
    await waitFor(async () => expect(await valueOf('Standard logging')).toHaveTextContent('On'));
    expect(await valueOf('Cookie logging')).toHaveTextContent('Off');
    unmount();

    mockCloudFront();
    renderApp(DISTRIBUTION_PATH);

    await waitFor(async () => expect(await valueOf('Standard logging')).toHaveTextContent('Off'));
  });

  it('should offer to try again when the destinations could not be read', async () => {
    mockCloudFront({ [DELIVERIES]: { status: 500, body: errorBody('InternalError', 'Broken.') } });
    renderApp(TAB);

    expect(await screen.findByText('Broken.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('the form of a log destination', () => {
  it('should add one', async () => {
    const fetchMock = mockCloudFront({
      [`POST ${DELIVERIES}`]: { status: 201, body: { logDelivery: { id: 'd3' } } },
    });
    renderApp(TAB);
    await screen.findByText('There are no access log destinations');
    await openMenu('Add', 'Amazon S3');
    await screen.findByRole('heading', { name: /^Add Amazon S3 destination/ });

    await press('Add destination');
    expect(screen.getByText('Choose a bucket.')).toBeInTheDocument();
    await choose(/^Destination/, 'shop-site');
    await userEvent.type(field(/^Prefix/), '/logs/');
    await userEvent.click(field(/^Partitioning/));
    await userEvent.paste('{DistributionId}/{yyyy}');
    expect(screen.getByText(/does not replace \{DistributionId\}/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Field delimiter/ })).not.toBeInTheDocument();
    await choose(/^Output format/, 'Plain');
    await choose(/^Field delimiter/, 'Comma');
    await press('Add destination');

    expect(
      await screen.findByText('Log destination shop-site/logs was created.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DELIVERIES)).toEqual([
      {
        bucketName: 'shop-site',
        prefix: 'logs',
        outputFormat: 'plain',
        fields: DEFAULT_LOG_FIELDS,
        fieldDelimiter: ',',
        suffixPath: '{DistributionId}/{yyyy}',
        isHiveCompatible: false,
      },
    ]);
  });

  it('should warn about a destination that the distribution has already', async () => {
    const existing = { ...delivery, destinationArn: 'arn:aws:s3:::shop-site/logs' };
    mockCloudFront({
      ...logDeliveries(existing),
      [`POST ${DELIVERIES}`]: { status: 201, body: { logDelivery: { id: 'd3' } } },
    });
    renderApp(`${DISTRIBUTION_PATH}/logging/create`);
    await screen.findByRole('heading', { name: /^Add Amazon S3 destination/ });

    await choose(/^Destination/, 'shop-site');
    await userEvent.type(field(/^Prefix/), 'logs/');
    expect(screen.queryByText(/every request is logged twice/)).not.toBeInTheDocument();
    await choose(/^Output format/, 'W3C');
    expect(screen.getByText(/every request is logged twice/)).toBeInTheDocument();
    await press('Add destination');

    expect(
      await screen.findByText('Log destination shop-site/logs was created.'),
    ).toBeInTheDocument();
  });

  it('should send no delimiter for JSON, also after another format was chosen', async () => {
    const fetchMock = mockCloudFront({
      [`POST ${DELIVERIES}`]: { status: 201, body: { logDelivery: { id: 'd3' } } },
    });
    renderApp(`${DISTRIBUTION_PATH}/logging/create`);
    await screen.findByRole('heading', { name: /^Add Amazon S3 destination/ });

    await choose(/^Destination/, 'shop-site');
    await choose(/^Output format/, 'Raw');
    await choose(/^Field delimiter/, 'Space');
    await choose(/^Output format/, 'JSON');
    await press('Add destination');

    await screen.findByText('Log destination shop-site was created.');
    expect(getRequestBodies(fetchMock, 'POST', DELIVERIES)).toMatchObject([
      { outputFormat: 'json', fieldDelimiter: '' },
    ]);
  });

  it('should keep stored values that the form would refuse', async () => {
    const stored = { ...delivery, fields: ['c-ip'], fieldDelimiter: '' };
    const fetchMock = mockCloudFront({
      ...logDeliveries(toLogGroup, stored),
      [`PUT ${DELIVERIES}/d1`]: { status: 204 },
    });
    renderApp(`${DISTRIBUTION_PATH}/logging/d1/edit`);
    expect(await screen.findByRole('button', { name: /^Field delimiter/ })).toHaveTextContent(
      'None',
    );
    expect(screen.getByText('shop-logs/site')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: /^Hive-compatible/ }));
    await press('Save changes');

    await screen.findByText('Log destination shop-logs/site was updated.');
    const loaded = { ...settings, fields: ['c-ip'], fieldDelimiter: '' };
    expect(getRequestBodies(fetchMock, 'PUT', `${DELIVERIES}/d1`)).toEqual([
      { ...loaded, isHiveCompatible: true, loaded },
    ]);
  });

  it('should write back a delimiter that JSON does not show', async () => {
    const stored: LogDelivery = { ...delivery, outputFormat: 'json', fieldDelimiter: ',' };
    const fetchMock = mockCloudFront({
      ...logDeliveries(stored),
      [`PUT ${DELIVERIES}/d1`]: { status: 204 },
    });
    renderApp(`${DISTRIBUTION_PATH}/logging/d1/edit`);
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Hive-compatible/ }));
    expect(screen.queryByRole('button', { name: /^Field delimiter/ })).not.toBeInTheDocument();

    await press('Save changes');

    await screen.findByText('Log destination shop-logs/site was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', `${DELIVERIES}/d1`)).toMatchObject([
      { fieldDelimiter: ',', isHiveCompatible: true },
    ]);
  });

  it('should show no format when none is stored', async () => {
    mockCloudFront(logDeliveries({ ...delivery, outputFormat: null }));
    renderApp(`${DISTRIBUTION_PATH}/logging/d1/edit`);

    expect((await valueOf('Output format'))?.textContent).toBe('-');
  });

  it('should need the date and the time once the fields change', async () => {
    mockCloudFront(logDeliveries(delivery));
    renderApp(`${DISTRIBUTION_PATH}/logging/d1/edit`);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove time' }));
    await press('Save changes');

    expect(screen.getByText('Every record needs the fields date and time.')).toBeInTheDocument();
  });

  it('should keep a field that was added elsewhere, and name what the next save replaces', async () => {
    const changed = {
      ...delivery,
      fields: ['date', 'time', 'c-ip', 'asn'],
      suffixPath: 'theirs/',
      fieldDelimiter: ',',
    };
    let hasChanged = false;
    const fetchMock = mockCloudFront({
      [DELIVERIES]: () => ({ body: { logDeliveries: [hasChanged ? changed : delivery] } }),
      [`PUT ${DELIVERIES}/d1`]: ({ body }: MockApiRequest) => {
        if (hasChanged && body !== undefined) return { status: 204 };
        hasChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed elsewhere.') };
      },
    });
    renderApp(`${DISTRIBUTION_PATH}/logging/d1/edit`);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove c-ip' }));
    await userEvent.type(field(/^Partitioning/), 'mine/');

    await press('Save changes');
    expect(await screen.findByText('Partitioning: theirs/')).toBeInTheDocument();
    expect(screen.queryByText('Field delimiter: Comma')).not.toBeInTheDocument();
    await press('Save changes');

    await screen.findByText('Log destination shop-logs/site was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', `${DELIVERIES}/d1`)[1]).toEqual({
      fields: ['date', 'time', 'asn'],
      suffixPath: '{yyyy}/mine/',
      fieldDelimiter: ',',
      isHiveCompatible: false,
      loaded: {
        fields: changed.fields,
        suffixPath: 'theirs/',
        fieldDelimiter: ',',
        isHiveCompatible: false,
      },
    });
  });

  it('should say that a destination is gone, and not edit one of another kind', async () => {
    mockCloudFront(logDeliveries(toLogGroup));
    const { unmount } = renderApp(`${DISTRIBUTION_PATH}/logging/d1/edit`);
    expect(await screen.findByText('Log destination not found')).toBeInTheDocument();
    unmount();

    renderApp(`${DISTRIBUTION_PATH}/logging/d2/edit`);

    expect(await screen.findByText('Log destination not found')).toBeInTheDocument();
  });
});

describe('the form of the legacy log destination', () => {
  it('should add one, and show why CloudFront refuses a bucket', async () => {
    let isAllowed = false;
    const fetchMock = mockCloudFront({
      [`PUT ${LEGACY}`]: () =>
        isAllowed
          ? { status: 204 }
          : { status: 400, body: errorBody('InvalidArgument', 'It does not enable ACL access.') },
    });
    renderApp(TAB);
    await screen.findByText('There are no access log destinations');
    await openMenu('Add', 'Amazon S3 (Legacy)');
    await screen.findByRole('heading', { name: /^Add Amazon S3 \(Legacy\) destination/ });

    await press('Add destination');
    expect(screen.getByText('Choose a bucket.')).toBeInTheDocument();
    await choose(/^S3 bucket/, 'shop-site');
    await userEvent.type(field(/^Log prefix/), 'old/');
    await press('Add destination');
    expect(await screen.findByText('It does not enable ACL access.')).toBeInTheDocument();
    isAllowed = true;
    await press('Add destination');

    expect(
      await screen.findByText('Legacy log destination shop-site/old/ was created.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', LEGACY)[1]).toEqual({
      isEnabled: true,
      bucket: 'shop-site.s3.amazonaws.com',
      prefix: 'old/',
      includesCookies: false,
      loaded: sampleDistribution.legacyLogging,
    });
  });

  it('should not offer a second one', async () => {
    mockCloudFront({}, withLegacy);
    renderApp(TAB);
    await rowOf('old-logs/shop/');

    await press('Add');

    expect(await screen.findByRole('menuitem', { name: /Legacy/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should name the bucket that the next save replaces', async () => {
    const bucket = 'their-logs.s3.amazonaws.com';
    const theirs = { ...withLegacy, legacyLogging: { ...legacyOn, bucket } };
    const fetchMock = mockChangedElsewhere('/legacy-logging', theirs, withLegacy);
    renderApp(`${DISTRIBUTION_PATH}/logging/legacy`);
    await screen.findByRole('heading', { name: /^Edit Amazon S3 \(Legacy\) destination/ });
    await userEvent.type(field(/^Log prefix/), 'new/');

    await press('Save changes');
    expect(await screen.findByText('S3 bucket: their-logs')).toBeInTheDocument();
    await press('Save changes');

    await screen.findByText('Legacy log destination old-logs/shop/new/ was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', LEGACY)[1]).toEqual({
      ...legacyOn,
      prefix: 'shop/new/',
      loaded: { ...legacyOn, bucket },
    });
  });

  it('should say that it was added elsewhere meanwhile, and replace that on a second save', async () => {
    const theirs = { ...legacyOn, bucket: 'their-logs.s3.amazonaws.com', prefix: 'theirs/' };
    const fetchMock = mockChangedElsewhere('/legacy-logging', {
      ...sampleDistribution,
      legacyLogging: theirs,
    });
    renderApp(`${DISTRIBUTION_PATH}/logging/legacy`);
    await screen.findByRole('heading', { name: /^Add Amazon S3 \(Legacy\) destination/ });
    await choose(/^S3 bucket/, 'shop-site');

    await press('Add destination');
    expect(await screen.findByText('S3 bucket: their-logs')).toBeInTheDocument();
    expect(screen.getByText('Log prefix: theirs/')).toBeInTheDocument();
    expect(screen.queryByText(/^Legacy logging: /)).not.toBeInTheDocument();
    await press('Add destination');

    await screen.findByText('Legacy log destination shop-site was created.');
    expect(getRequestBodies(fetchMock, 'PUT', LEGACY)[1]).toEqual({
      isEnabled: true,
      bucket: 'shop-site.s3.amazonaws.com',
      prefix: '',
      // Not a field that the user changed
      includesCookies: true,
      loaded: theirs,
    });
  });

  it.each([
    ['the prefix', () => userEvent.type(field(/^Log prefix/), 'new/'), { prefix: 'shop/new/' }],
    [
      'the cookies',
      () => userEvent.click(screen.getByRole('radio', { name: 'Off' })),
      { includesCookies: false },
    ],
  ])('should be switched on again after a change of %s', async (_case, edit, changes) => {
    const off = { isEnabled: false, bucket: '', prefix: '', includesCookies: true };
    const fetchMock = mockChangedElsewhere(
      '/legacy-logging',
      { ...sampleDistribution, legacyLogging: off },
      withLegacy,
    );
    renderApp(`${DISTRIBUTION_PATH}/logging/legacy`);
    await screen.findByRole('heading', { name: /^Edit Amazon S3 \(Legacy\) destination/ });
    await edit();

    await press('Save changes');
    expect(await screen.findByText('Legacy logging: Off')).toBeInTheDocument();
    await press('Save changes');

    await screen.findByText(/^Legacy log destination .* was updated\.$/);
    expect(getRequestBodies(fetchMock, 'PUT', LEGACY)[1]).toEqual({
      ...legacyOn,
      ...changes,
      loaded: off,
    });
  });

  it('should be switched on also with the bucket that is still stored', async () => {
    const off = { ...legacyOn, isEnabled: false };
    const fetchMock = mockCloudFront(
      { [`PUT ${LEGACY}`]: { status: 204 } },
      { ...sampleDistribution, legacyLogging: off },
    );
    renderApp(`${DISTRIBUTION_PATH}/logging/legacy`);
    await screen.findByRole('heading', { name: /^Add Amazon S3 \(Legacy\) destination/ });

    await press('Add destination');

    await screen.findByText('Legacy log destination old-logs/shop/ was created.');
    expect(getRequestBodies(fetchMock, 'PUT', LEGACY)).toEqual([{ ...legacyOn, loaded: off }]);
  });
});
