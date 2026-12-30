import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  ACCESS_CONTROL_ID,
  BUCKET_DOMAIN,
  bucketOrigin,
  customOrigin,
  DISTRIBUTION_API,
  DISTRIBUTION_PATH,
  mockChangedElsewhere,
  mockCloudFront,
  sampleControl,
  sampleDistribution,
} from '../cloudfront-test-data';

const ORIGINS = `${DISTRIBUTION_API}/origins`;
const GROUPS = `${DISTRIBUTION_API}/origin-groups`;
const ACCESS = `${ORIGINS}/site/bucket-access`;
const ORIGINS_TAB = `${DISTRIBUTION_PATH}?tab=origins`;
const EDIT_CUSTOM = `${DISTRIBUTION_PATH}/origins/edit?origin=shop%2Fapi`;

async function openForm(path: string) {
  renderApp(path);
  await screen.findByRole('combobox', { name: /^Origin domain/ });
  return userEvent.setup();
}

async function openOriginsTab() {
  renderApp(ORIGINS_TAB);
  await screen.findByRole('rowheader', { name: 'site' });
  return userEvent.setup();
}

describe('the form of an origin', () => {
  it('should create an origin with a new access control', async () => {
    const fetchMock = mockCloudFront({
      [`POST ${ORIGINS}`]: { status: 201, body: { origin: { id: 'second' } } },
      'POST /api/cloudfront/origin-access-controls': {
        status: 201,
        body: { originAccessControl: { id: ACCESS_CONTROL_ID } },
      },
    });
    const user = await openForm(`${DISTRIBUTION_PATH}/origins/create`);

    await user.type(screen.getByRole('combobox', { name: /^Origin domain/ }), BUCKET_DOMAIN);
    const name = screen.getByRole('textbox', { name: 'Name' });
    expect(name).toHaveValue(BUCKET_DOMAIN);
    await user.clear(name);
    await user.type(name, 'second');
    await user.click(screen.getByRole('button', { name: 'Create origin' }));
    expect(screen.getByText('Choose an origin access control, or create one.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create new OAC' }));
    const dialog = screen.getByRole('dialog', { name: 'Create new OAC' });
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(
      await screen.findByText(`Origin access control ${BUCKET_DOMAIN} was created.`),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create origin' }));

    expect(await screen.findByText('Origin second was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ORIGINS)).toEqual([
      { ...bucketOrigin, id: 'second', domainName: BUCKET_DOMAIN },
    ]);
  });

  it('should refuse the name of another origin', async () => {
    mockCloudFront();
    const user = await openForm(`${DISTRIBUTION_PATH}/origins/create`);

    await user.type(screen.getByRole('combobox', { name: /^Origin domain/ }), 'https://x');
    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'both');
    await user.click(screen.getByRole('button', { name: 'Create origin' }));

    expect(screen.getByText(/^Enter a domain name without a protocol/)).toBeInTheDocument();
    expect(screen.getByText(/^Another origin or origin group/)).toBeInTheDocument();
  });

  it('should keep every value that the user left alone, also one that it would refuse', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${ORIGINS}`]: { status: 204 } });
    const user = await openForm(EDIT_CUSTOM);

    const path = screen.getByRole('textbox', { name: /^Origin path/ });
    await user.clear(path);
    await user.type(path, '/v2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Origin shop/api was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)).toEqual([
      { ...customOrigin, path: '/v2', loaded: customOrigin },
    ]);
  });

  it('should open the additional settings when one of them has an error', async () => {
    mockCloudFront();
    const user = await openForm(EDIT_CUSTOM);

    const section = screen.getByRole('button', { name: 'Additional settings' });
    await user.click(section);
    await user.clear(screen.getByRole('textbox', { name: /^Response timeout/ }));
    await user.click(section);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Enter a whole number from 1 to 120.')).toBeInTheDocument();
  });

  it('should not undo a change that was made elsewhere', async () => {
    const changed = { ...customOrigin, protocolPolicy: 'http-only', keepAliveTimeout: 60 };
    const fetchMock = mockChangedElsewhere('/origins', {
      ...sampleDistribution,
      origins: [bucketOrigin, changed],
    });
    const user = await openForm(EDIT_CUSTOM);

    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.type(screen.getByRole('textbox', { name: /^Header name 2/ }), 'X-Second');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/^The origin changed since/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'HTTP only' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)).toHaveLength(2));
    expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)[1]).toEqual({
      ...changed,
      customHeaders: [...customOrigin.customHeaders, { name: 'X-Second', value: '' }],
      loaded: changed,
    });
  });

  it('should say so when the origin is gone', async () => {
    mockCloudFront();

    renderApp(`${DISTRIBUTION_PATH}/origins/edit?origin=gone`);

    expect(await screen.findByText('Origin not found')).toBeInTheDocument();
  });

  it('should show the access identity of an origin that has one, and keep it', async () => {
    const identity = 'origin-access-identity/cloudfront/E0000000000005';
    const withIdentity = {
      ...bucketOrigin,
      originAccessControlId: null,
      originAccessIdentity: identity,
    };
    const fetchMock = mockCloudFront(
      { [`PUT ${ORIGINS}`]: { status: 204 } },
      { ...sampleDistribution, origins: [withIdentity, customOrigin] },
    );
    const user = await openForm(`${DISTRIBUTION_PATH}/origins/edit?origin=site`);

    expect(screen.getByRole('radio', { name: /^Legacy access identities/ })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: /^Origin path/ }), '/site');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)[0]).toMatchObject({
      path: '/site',
      originAccessIdentity: identity,
    });
  });
});

describe('the Origins tab', () => {
  it('should offer the policy that the bucket needs', async () => {
    let isGranted = false;
    const fetchMock = mockCloudFront({
      [ACCESS]: () => ({
        body: { bucketAccess: { bucketName: 'shop-site', policy: '{"Id":"1"}', isGranted } },
      }),
      [`POST ${ACCESS}`]: () => {
        isGranted = true;
        return { status: 204 };
      },
    });
    const user = await openOriginsTab();

    expect(await screen.findByText('The S3 bucket policy needs to be updated')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy policy' }));
    expect(await navigator.clipboard.readText()).toBe('{"Id":"1"}');
    await user.click(screen.getByRole('button', { name: 'Update bucket policy' }));

    expect(
      await screen.findByText('The policy of the bucket shop-site was updated.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText('The S3 bucket policy needs to be updated'),
      ).not.toBeInTheDocument(),
    );
    expect(getRequestBodies(fetchMock, 'POST', ACCESS)).toHaveLength(1);
  });

  it('should say why the policy of a bucket is unknown', async () => {
    mockCloudFront({
      [ACCESS]: { status: 404, body: errorBody('NoSuchBucket', 'The bucket does not exist.') },
    });

    await openOriginsTab();

    expect(await screen.findByText(/^The bucket policy of the origin site/)).toBeInTheDocument();
    expect(screen.getByText('The bucket does not exist.')).toBeInTheDocument();
  });

  it('should not delete an origin that a behavior uses', async () => {
    mockCloudFront();
    const user = await openOriginsTab();

    await user.click(screen.getByRole('radio', { name: 'Select site' }));
    const [deleteOrigin] = screen.getAllByRole('button', { name: 'Delete' }).slice(1);

    expect(deleteOrigin).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText('Behaviors use this origin: /images/*, Default (*).'),
    ).toBeInTheDocument();
  });

  it('should delete an origin group by its name', async () => {
    const fetchMock = mockCloudFront({ [`DELETE ${GROUPS}/both`]: { status: 204 } });
    const user = await openOriginsTab();

    await user.click(screen.getByRole('radio', { name: 'Select both' }));
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Origin group both was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${GROUPS}/both`)).toHaveLength(1);
  });
});

describe('the form of an origin group', () => {
  it('should create a group of two different origins', async () => {
    const fetchMock = mockCloudFront({
      [`POST ${GROUPS}`]: { status: 201, body: { originGroup: { id: 'second' } } },
    });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}/origin-groups/create`);

    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'second');
    const choose = async (field: RegExp, option: RegExp) => {
      await user.click(screen.getByRole('button', { name: field }));
      await user.click(await screen.findByRole('option', { name: option }));
    };
    await choose(/^Primary origin/, /^site/);
    await choose(/^Secondary origin/, /^site/);
    await user.click(screen.getByRole('button', { name: 'Create origin group' }));
    expect(screen.getByText('Choose another origin than the primary one.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one status code.')).toBeInTheDocument();
    await choose(/^Secondary origin/, /^shop\/api/);
    await user.click(screen.getByRole('checkbox', { name: /503/ }));
    await user.click(screen.getByRole('checkbox', { name: /404/ }));
    await user.click(screen.getByRole('button', { name: 'Create origin group' }));

    expect(await screen.findByText('Origin group second was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GROUPS)).toEqual([
      { id: 'second', originIds: ['site', 'shop/api'], statusCodes: [404, 503] },
    ]);
  });

  it('should send the stored group with an edit', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${GROUPS}`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}/origin-groups/edit?group=both`);

    await user.click(await screen.findByRole('checkbox', { name: /504/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Origin group both was updated.')).toBeInTheDocument();
    const [stored] = sampleDistribution.originGroups;
    expect(getRequestBodies(fetchMock, 'PUT', GROUPS)).toEqual([
      { ...stored, statusCodes: [500, 502, 504], loaded: stored },
    ]);
  });
});

describe('the list and the page of an origin access control', () => {
  const CONTROLS = '/api/cloudfront/origin-access-controls';
  const CONTROL = `${CONTROLS}/${ACCESS_CONTROL_ID}`;
  const stored = {
    name: sampleControl.name,
    description: 'two  blanks',
    originType: 's3',
    signingBehavior: 'no-override',
    signingProtocol: 'sigv4a',
  };
  const detail = {
    ...sampleControl,
    ...stored,
    usedBy: [{ distributionId: 'E0000000000001', originId: 'site' }],
  };

  it('should save only what the user changed', async () => {
    const fetchMock = mockCloudFront({
      [CONTROL]: { body: { originAccessControl: detail } },
      [`PUT ${CONTROL}`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp('/cloudfront/origin-access');

    await user.click(await screen.findByRole('radio', { name: 'Select shop-control' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit origin access control' });
    const name = await within(dialog).findByRole('textbox', { name: 'Name' });
    await user.type(name, '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Origin access control shop-control-2 was updated.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', CONTROL)).toEqual([
      { ...stored, name: 'shop-control-2', loaded: stored },
    ]);
  });

  it('should keep the other change after a save that was refused', async () => {
    const changed = { ...stored, description: 'Changed elsewhere' };
    let hasChanged = false;
    const fetchMock = mockCloudFront({
      [CONTROL]: () => ({
        body: { originAccessControl: hasChanged ? { ...detail, ...changed } : detail },
      }),
      [`PUT ${CONTROL}`]: () => {
        if (hasChanged) return { status: 204 };
        hasChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed.') };
      },
    });
    const user = userEvent.setup();
    renderApp(`/cloudfront/origin-access/${ACCESS_CONTROL_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('radio', { name: 'Do not sign requests' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByText(/^The origin access control changed/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', CONTROL)).toHaveLength(2));
    expect(getRequestBodies(fetchMock, 'PUT', CONTROL)[1]).toEqual({
      ...changed,
      signingBehavior: 'never',
      loaded: changed,
    });
  });

  it('should name the origins that use a control, and say why it was not deleted', async () => {
    mockCloudFront({
      [CONTROL]: { body: { originAccessControl: detail } },
      [`DELETE ${CONTROL}`]: {
        status: 409,
        body: errorBody('OriginAccessControlInUse', 'The control is in use.'),
      },
    });
    const user = userEvent.setup();
    renderApp(`/cloudfront/origin-access/${ACCESS_CONTROL_ID}`);

    expect(await screen.findByRole('link', { name: 'E0000000000001' })).toHaveAttribute(
      'href',
      '/cloudfront/distributions/E0000000000001?tab=origins',
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Failed to delete origin access control')).toBeInTheDocument();
    expect(screen.getByText('The control is in use.')).toBeInTheDocument();
  });
});
