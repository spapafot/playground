import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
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
import type { Origin } from '../cloudfront-types';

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

async function changeDomain(user: UserEvent, domainName: string) {
  const field = screen.getByRole('combobox', { name: /^Origin domain/ });
  await user.clear(field);
  await user.click(field);
  await user.paste(domainName);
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

  it('should open the additional settings for an error and keep them open for the correction', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${ORIGINS}`]: { status: 204 } });
    const user = await openForm(EDIT_CUSTOM);

    const section = screen.getByRole('button', { name: 'Additional settings' });
    await user.click(section);
    await user.clear(screen.getByRole('textbox', { name: /^Response timeout/ }));
    await user.click(section);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Enter a whole number from 1 to 120.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /^Response timeout/ }), '60');
    expect(section).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)[0]).toMatchObject({ responseTimeout: 60 });
  });

  it('should say what the emulator does with each of the additional settings', async () => {
    mockCloudFront();
    const user = await openForm(EDIT_CUSTOM);
    await user.click(screen.getByRole('button', { name: 'Additional settings' }));

    for (const [topic, effect] of [
      ['Connection attempts and timeout', /keeps both settings, but they have no effect/],
      ['Response timeout', /counts the time of the whole answer/],
      ['Keep-alive timeout', /keeps the setting, but it has no effect/],
      ['Response completion timeout', /keeps the setting, but it has no effect/],
    ] as const) {
      await user.click(screen.getAllByRole('button', { name: `Info: ${topic}` })[0]!);
      expect(await screen.findByRole('heading', { name: topic })).toBeInTheDocument();
      expect(screen.getByText(effect)).toBeInTheDocument();
    }
  });

  it('should refuse a header that fails every request, and say what a stored one does', async () => {
    const broken = { name: 'X-Team', value: 'Gr\u00fcn' };
    const origin = { ...customOrigin, customHeaders: [broken] };
    const fetchMock = mockCloudFront(
      { [`PUT ${ORIGINS}`]: { status: 204 } },
      { ...sampleDistribution, origins: [bucketOrigin, origin] },
    );
    const user = await openForm(EDIT_CUSTOM);
    const warning = /^The value of X-Team has a line break or .* the status 502/;
    expect(screen.getByText(warning)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.type(screen.getByRole('textbox', { name: /^Header name 2/ }), 'X-Shop');
    const value = screen.getByRole('textbox', { name: /^Header value 2/ });
    await user.type(value, 'caf\u00e9');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getAllByText(/^A header can have only ASCII characters/)).toHaveLength(1);
    await user.clear(value);
    await user.type(value, 'blue');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)[0]).toMatchObject({
      customHeaders: [broken, { name: 'X-Shop', value: 'blue' }],
    });
    // The tab of the origins says it too
    expect(await screen.findByText(warning)).toBeInTheDocument();
  });

  it('should take a port and a timeout that CloudFront takes, and no other', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${ORIGINS}`]: { status: 204 } });
    const user = await openForm(EDIT_CUSTOM);
    const enter = async (name: RegExp, value: string) => {
      const field = screen.getByRole('textbox', { name });
      await user.clear(field);
      await user.type(field, value);
    };
    await user.click(screen.getByRole('button', { name: 'Additional settings' }));

    await enter(/^HTTP port/, '81');
    await enter(/^Keep-alive timeout/, '121');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Enter 80, 443 or a port from 1024 to 65535.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1 to 120.')).toBeInTheDocument();
    await enter(/^HTTP port/, '443');
    await enter(/^Keep-alive timeout/, '120');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', ORIGINS)[0]).toMatchObject({
      httpPort: 443,
      keepAliveTimeout: 120,
    });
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

  it('should name the settings of the connection that the next save replaces', async () => {
    const changed = {
      ...customOrigin,
      protocolPolicy: 'https-only',
      httpsPort: 8443,
      sslProtocols: ['TLSv1.1', 'TLSv1.2'],
      ipAddressType: 'dualstack',
    };
    mockChangedElsewhere('/origins', { ...sampleDistribution, origins: [bucketOrigin, changed] });
    const user = await openForm(EDIT_CUSTOM);

    await user.clear(screen.getByRole('textbox', { name: /^HTTP port/ }));
    await user.type(screen.getByRole('textbox', { name: /^HTTP port/ }), '8080');
    await user.click(screen.getByRole('radio', { name: 'SSLv3' }));
    await user.click(screen.getByRole('button', { name: 'Additional settings' }));
    await user.click(screen.getByRole('radio', { name: /^IPv6-only/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    for (const text of [
      'Protocol: HTTPS only',
      'HTTPS port: 8443',
      'Minimum Origin SSL protocol: TLSv1.2, TLSv1.1',
      'Origin IP address type: Dualstack (IPv4 and IPv6)',
    ]) {
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
  });

  it('should name the access control that the next save replaces', async () => {
    const other = { ...sampleControl, id: 'E0000000000008', name: 'other-control' };
    const changed = { ...bucketOrigin, originAccessControlId: other.id };
    mockChangedElsewhere(
      '/origins',
      { ...sampleDistribution, origins: [changed, customOrigin] },
      sampleDistribution,
      {
        '/api/cloudfront/origin-access-controls': {
          body: { originAccessControls: [sampleControl, other] },
        },
      },
    );
    const user = await openForm(`${DISTRIBUTION_PATH}/origins/edit?origin=site`);

    await user.click(await screen.findByRole('radio', { name: /^Public/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Origin access control: other-control')).toBeInTheDocument();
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

describe('a new domain of an origin', () => {
  const FUNCTION_DOMAIN = 'abc123.lambda-url.us-east-1.on.aws';
  const functionControl = {
    ...sampleControl,
    id: 'E0000000000008',
    name: 'function-control',
    originType: 'lambda',
  };
  const functionOrigin: Origin = {
    ...customOrigin,
    id: 'site',
    domainName: FUNCTION_DOMAIN,
    path: '',
    originAccessControlId: functionControl.id,
    customHeaders: [],
    sslProtocols: ['TLSv1.2'],
  };

  async function openWith(origin: Origin) {
    const fetchMock = mockCloudFront(
      {
        [`PUT ${ORIGINS}`]: { status: 204 },
        '/api/cloudfront/origin-access-controls': {
          body: { originAccessControls: [sampleControl, functionControl] },
        },
      },
      { ...sampleDistribution, origins: [origin, customOrigin] },
    );
    const user = await openForm(`${DISTRIBUTION_PATH}/origins/edit?origin=site`);
    return { user, sent: () => getRequestBodies(fetchMock, 'PUT', ORIGINS) };
  }

  it('should send no access control for a domain that cannot have one', async () => {
    const { user, sent } = await openWith(functionOrigin);

    await changeDomain(user, '127.0.0.1:9916');
    expect(screen.queryByRole('radio', { name: 'Public' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toMatchObject({
      kind: 'custom',
      domainName: '127.0.0.1:9916',
      originAccessControlId: null,
    });
  });

  it('should ask for an access control of the new type, and still know the one of the old type', async () => {
    const { user, sent } = await openWith(functionOrigin);
    const control = () => screen.getByRole('button', { name: /^Origin access control/ });
    expect(await screen.findByText('function-control')).toBeInTheDocument();

    await changeDomain(user, BUCKET_DOMAIN);
    expect(screen.queryByText('function-control')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Choose an origin access control, or create one.')).toBeInTheDocument();
    expect(sent()).toHaveLength(0);
    await user.click(control());
    await user.click(await screen.findByRole('option', { name: /shop-control/ }));
    await changeDomain(user, FUNCTION_DOMAIN);
    expect(screen.getByText('function-control')).toBeInTheDocument();
    await changeDomain(user, BUCKET_DOMAIN);
    expect(screen.getByText('shop-control')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toMatchObject({ kind: 's3', originAccessControlId: ACCESS_CONTROL_ID });
  });

  it('should ask for an access control when a function takes the place of a bucket with an identity', async () => {
    const { user, sent } = await openWith({
      ...bucketOrigin,
      originAccessControlId: null,
      originAccessIdentity: 'origin-access-identity/cloudfront/E0000000000005',
    });

    await changeDomain(user, FUNCTION_DOMAIN);
    expect(screen.getByRole('radio', { name: /^Origin access control settings/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Choose an origin access control, or create one.')).toBeInTheDocument();
    expect(sent()).toHaveLength(0);
  });

  it('should offer no access control for a custom origin with the domain of a bucket', async () => {
    const customBucket: Origin = { ...customOrigin, id: 'site', domainName: BUCKET_DOMAIN };
    const { user } = await openWith(customBucket);

    expect(screen.getByRole('radio', { name: 'HTTPS only' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Public' })).not.toBeInTheDocument();
    await changeDomain(user, 'other-site.s3.us-east-1.amazonaws.com');

    expect(screen.getByRole('radio', { name: 'Public' })).toBeInTheDocument();
  });

  it('should keep a VPC origin one, whatever its domain is', async () => {
    const vpcOrigin: Origin = {
      ...bucketOrigin,
      kind: 'vpc',
      domainName: 'internal.example.com',
      originAccessControlId: null,
    };
    const { user, sent } = await openWith(vpcOrigin);

    await changeDomain(user, BUCKET_DOMAIN);
    expect(screen.queryByRole('radio', { name: 'Public' })).not.toBeInTheDocument();
    await changeDomain(user, 'other.example.com');
    expect(screen.queryByRole('radio', { name: 'HTTP only' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toEqual({
      ...vpcOrigin,
      domainName: 'other.example.com',
      loaded: vpcOrigin,
    });
  });
});

describe('the Origins tab', () => {
  it('should link the origins, and offer to create the first origin group', async () => {
    mockCloudFront({}, { ...sampleDistribution, originGroups: [] });
    const user = await openOriginsTab();

    expect(screen.getByRole('link', { name: 'shop/api' })).toHaveAttribute(
      'href',
      `${DISTRIBUTION_PATH}/origins/edit?origin=shop%2Fapi`,
    );
    const [, emptyAction] = screen.getAllByRole('button', { name: 'Create origin group' });
    await user.click(emptyAction!);

    expect(await screen.findByRole('heading', { name: 'Create origin group' })).toBeInTheDocument();
  });

  it('should offer the policy that the bucket needs', async () => {
    let isGranted = false;
    const fetchMock = mockCloudFront({
      [ACCESS]: () => ({
        body: {
          bucketAccess: {
            bucketName: 'shop-site',
            policy: '{"Id":"1"}',
            access: isGranted ? 'granted' : 'missing',
            canGrant: !isGranted,
          },
        },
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

  it.each([
    ['denied', false, 'The S3 bucket policy denies access'],
    ['unclear', true, 'The S3 bucket policy may not give access to every object'],
  ])('should say so when the access to a bucket is %s', async (access, canGrant, title) => {
    mockCloudFront({
      [ACCESS]: {
        body: { bucketAccess: { bucketName: 'shop-site', policy: '{}', access, canGrant } },
      },
    });

    await openOriginsTab();

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: 'Update bucket policy' })).toHaveLength(
      canGrant ? 1 : 0,
    );
    expect(screen.getByRole('link', { name: 'shop-site' })).toHaveAttribute(
      'href',
      '/s3/buckets/shop-site?tab=permissions',
    );
  });

  it('should say that an access control that never signs opens no private bucket', async () => {
    const unsigned = { ...sampleControl, signingBehavior: 'never' };
    mockCloudFront({
      '/api/cloudfront/origin-access-controls': { body: { originAccessControls: [unsigned] } },
      [ACCESS]: {
        body: {
          bucketAccess: {
            bucketName: 'shop-site',
            policy: '{}',
            access: 'missing',
            canGrant: true,
          },
        },
      },
    });

    await openOriginsTab();

    expect(
      await screen.findByText("The origin access control doesn't sign requests"),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'shop-control' })).toHaveAttribute(
      'href',
      `/cloudfront/origin-access/${ACCESS_CONTROL_ID}`,
    );
    expect(screen.queryByRole('button', { name: 'Update bucket policy' })).not.toBeInTheDocument();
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

    expect(await screen.findByRole('heading', { name: 'Origin access' })).toBeInTheDocument();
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
    expect(screen.getByText('SigV4a')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Failed to delete origin access control')).toBeInTheDocument();
    expect(screen.getByText('The control is in use.')).toBeInTheDocument();
  });
});
