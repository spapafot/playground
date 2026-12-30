import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CACHING_OPTIMIZED,
  DISTRIBUTION_ID,
  DISTRIBUTION_PATH,
  mockCloudFront,
  POLICY_OPTIONS,
} from '../cloudfront-test-data';
import type {
  CachePolicySettings,
  OriginRequestPolicySettings,
  PolicyBase,
  PolicyDetail,
  PolicySummary,
  ResponseHeadersPolicySettings,
} from '../cloudfront-types';

const CACHE_API = '/api/cloudfront/cache-policies';
const CACHE_PAGE = '/cloudfront/policies/cache';
const REQUEST_API = '/api/cloudfront/origin-request-policies';
const REQUEST_PAGE = '/cloudfront/policies/origin-request';
const HEADERS_API = '/api/cloudfront/response-headers-policies';
const HEADERS_PAGE = '/cloudfront/policies/response-headers';
const OWN_ID = 'own-cache';

const NONE = { behavior: 'none', names: [] };

const managedRow: PolicySummary = {
  id: CACHING_OPTIMIZED,
  name: 'Managed-CachingOptimized',
  description: 'For buckets',
  isManaged: true,
  lastModifiedAt: null,
  distributionCount: 2,
};
const ownRow: PolicySummary = {
  id: OWN_ID,
  name: 'shop-cache',
  description: null,
  isManaged: false,
  lastModifiedAt: '2027-01-05T10:00:00.000Z',
  distributionCount: 1,
};

const cacheSettings: CachePolicySettings = {
  name: 'shop-cache',
  description: 'For the shop',
  minTtl: 1,
  defaultTtl: 60,
  maxTtl: 600,
  headers: { behavior: 'whitelist', names: ['Accept-Language'] },
  queryStrings: { behavior: 'allExcept', names: ['utm', 'ref'] },
  cookies: NONE,
  supportsGzip: true,
  supportsBrotli: false,
};

const requestSettings: OriginRequestPolicySettings = {
  name: 'shop-request',
  description: '',
  headers: { behavior: 'allViewer', names: [] },
  queryStrings: { behavior: 'all', names: [] },
  cookies: NONE,
};

const headersSettings: ResponseHeadersPolicySettings = {
  name: 'shop-headers',
  description: '',
  cors: {
    allowedOrigins: ['https://www.example.com'],
    allowedHeaders: ['*'],
    allowedMethods: ['GET', 'HEAD'],
    exposedHeaders: [],
    maxAge: 600,
    allowsCredentials: false,
    overridesOrigin: true,
  },
  strictTransportSecurity: null,
  contentTypeOptions: { overridesOrigin: false },
  frameOptions: { option: 'DENY', overridesOrigin: true },
  xssProtection: null,
  referrerPolicy: null,
  contentSecurityPolicy: null,
  customHeaders: [{ name: 'X-Shop', value: 'open', overridesOrigin: false }],
  removedHeaders: ['X-Powered-By'],
  serverTiming: { isEnabled: true, samplingRate: null },
};

function detailOf<Settings extends PolicyBase>(settings: Settings): PolicyDetail<Settings> {
  return {
    id: OWN_ID,
    isManaged: false,
    lastModifiedAt: '2027-01-05T10:00:00.000Z',
    settings,
    usedBy: [
      { distributionId: DISTRIBUTION_ID, description: 'Shop', pathPatterns: ['/api/*', null] },
    ],
  };
}

async function choose(user: UserEvent, field: RegExp, option: RegExp): Promise<void> {
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

/** The policy after another client changed it: the first save is refused. */
function mockPolicyChangedElsewhere<Settings extends PolicyBase>(
  path: string,
  key: string,
  opened: Settings,
  changed: Settings,
) {
  let hasChanged = false;
  return mockApi({
    [path]: () => ({ body: { [key]: detailOf(hasChanged ? changed : opened) } }),
    [`PUT ${path}`]: () => {
      if (hasChanged) return { status: 204 };
      hasChanged = true;
      return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed elsewhere.') };
    },
  });
}

describe('the list of policies', () => {
  it('should show managed and own policies apart', async () => {
    mockApi({ [CACHE_API]: { body: { cachePolicies: [ownRow, managedRow] } } });
    renderApp(CACHE_PAGE);

    const link = await screen.findByRole('link', { name: 'CachingOptimized' });
    expect(link).toHaveAttribute('href', `${CACHE_PAGE}/${CACHING_OPTIMIZED}`);
    const row = screen.getByRole('row', { name: /shop-cache/ });
    expect(within(row).getByRole('cell', { name: '1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Custom policies\s*\(1\)/ })).toBeInTheDocument();
  });

  it('should show the policies of another kind in the tab of that kind', async () => {
    mockApi({
      [CACHE_API]: { body: { cachePolicies: [managedRow] } },
      [REQUEST_API]: { body: { originRequestPolicies: [] } },
    });
    renderApp(CACHE_PAGE);
    const user = userEvent.setup();
    await screen.findByRole('link', { name: 'CachingOptimized' });

    await user.click(screen.getByRole('tab', { name: 'Origin request' }));

    expect(await screen.findByText('No custom origin request policies')).toBeInTheDocument();
    await user.click(
      screen.getAllByRole('button', { name: 'Create origin request policy' })[0] as HTMLElement,
    );
    expect(
      await screen.findByRole('heading', { name: 'Create origin request policy' }),
    ).toBeInTheDocument();
  });

  it('should delete a policy and say why one in use stays', async () => {
    let isInUse = true;
    let policies = [managedRow, ownRow];
    mockApi({
      [CACHE_API]: () => ({ body: { cachePolicies: policies } }),
      [`DELETE ${CACHE_API}/${OWN_ID}`]: () => {
        if (isInUse) return { status: 409, body: errorBody('CachePolicyInUse', 'It is in use.') };
        policies = [managedRow];
        return { status: 204 };
      },
    });
    renderApp(CACHE_PAGE);
    const user = userEvent.setup();
    const confirm = async () => {
      await user.click(await screen.findByRole('radio', { name: /shop-cache/ }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete cache policy' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    };

    await confirm();
    expect(await screen.findByText('It is in use.')).toBeInTheDocument();
    isInUse = false;
    await confirm();

    expect(await screen.findByText('Cache policy shop-cache was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No custom cache policies')).toBeInTheDocument();
  });

  it('should offer to load the policies again', async () => {
    let fails = true;
    mockApi({
      [CACHE_API]: () =>
        fails
          ? { status: 400, body: errorBody('InvalidArgument', 'Try it later.') }
          : { body: { cachePolicies: [managedRow] } },
    });
    renderApp(CACHE_PAGE);
    const user = userEvent.setup();
    expect(await screen.findByText('Try it later.')).toBeInTheDocument();
    fails = false;

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'CachingOptimized' })).toBeInTheDocument();
  });

  it('should mark the item of the side navigation for every kind', async () => {
    mockApi({
      [CACHE_API]: { body: { cachePolicies: [managedRow] } },
      [REQUEST_API]: { body: { originRequestPolicies: [] } },
    });
    renderApp('/cloudfront/policies');
    const user = userEvent.setup();
    const isMarked = () =>
      screen
        .getAllByRole('link', { name: 'Policies' })
        .some((link) => link.getAttribute('aria-current') === 'page');

    expect(await screen.findByRole('link', { name: 'CachingOptimized' })).toBeInTheDocument();
    expect(isMarked()).toBe(true);
    await user.click(screen.getByRole('tab', { name: 'Origin request' }));
    expect(await screen.findByText('No custom origin request policies')).toBeInTheDocument();
    expect(isMarked()).toBe(true);
  });

  it.each(['', '/create'])('should say that there is no such kind of policy: %s', async (part) => {
    mockApi({});
    renderApp(`/cloudfront/policies/other${part}`);

    expect(await screen.findByText('Page not found')).toBeInTheDocument();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(within(breadcrumbs).getAllByText('Policies')).not.toHaveLength(0);
    expect(within(breadcrumbs).queryByText(/cache/i)).not.toBeInTheDocument();
  });
});

describe('the page of a policy', () => {
  it('should show the settings and what uses them', async () => {
    mockApi({ [`${CACHE_API}/${OWN_ID}`]: { body: { cachePolicy: detailOf(cacheSettings) } } });
    renderApp(`${CACHE_PAGE}/${OWN_ID}`);

    expect(await screen.findByRole('heading', { name: 'shop-cache' })).toBeInTheDocument();
    expect(screen.getByText('Include all query strings except: utm, ref')).toBeInTheDocument();
    expect(screen.getByText('600 seconds')).toBeInTheDocument();
    const row = screen.getByRole('row', { name: new RegExp(DISTRIBUTION_ID) });
    expect(within(row).getByText('/api/*, Default (*)')).toBeInTheDocument();
    expect(within(row).getByRole('link')).toHaveAttribute(
      'href',
      `${DISTRIBUTION_PATH}?tab=behaviors`,
    );
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(await within(breadcrumbs).findAllByText('shop-cache')).not.toHaveLength(0);
  });

  it('should offer no change of a managed policy', async () => {
    const managed = {
      ...detailOf({ ...cacheSettings, name: 'Managed-CachingOptimized' }),
      isManaged: true,
      lastModifiedAt: null,
      usedBy: [],
    };
    mockApi({ [`${CACHE_API}/${CACHING_OPTIMIZED}`]: { body: { cachePolicy: managed } } });
    renderApp(`${CACHE_PAGE}/${CACHING_OPTIMIZED}`);

    expect(await screen.findByRole('heading', { name: 'CachingOptimized' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByText('No distribution uses this cache policy.')).toBeInTheDocument();
  });

  it('should keep the whole name of a custom policy that begins like a managed one', async () => {
    const policy = detailOf({ ...cacheSettings, name: 'Managed-shop' });
    mockApi({ [`${CACHE_API}/${OWN_ID}`]: { body: { cachePolicy: policy } } });
    renderApp(`${CACHE_PAGE}/${OWN_ID}`);

    expect(await screen.findByRole('heading', { name: 'Managed-shop' })).toBeInTheDocument();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(await within(breadcrumbs).findAllByText('Managed-shop')).not.toHaveLength(0);
  });

  it('should say what stored header values do that CloudFront fails with', async () => {
    const policy = detailOf({
      ...headersSettings,
      contentSecurityPolicy: { policy: "default-src 'self';\nimg-src *;", overridesOrigin: true },
      customHeaders: [{ name: 'X-Team', value: 'Gr\u00fcn', overridesOrigin: true }],
      xssProtection: {
        isEnabled: true,
        blocks: true,
        reportUri: 'https://www.example.com/r',
        overridesOrigin: false,
      },
    });
    mockApi({ [`${HEADERS_API}/${OWN_ID}`]: { body: { responseHeadersPolicy: policy } } });
    renderApp(`${HEADERS_PAGE}/${OWN_ID}`);

    expect(
      await screen.findByText(/^The value of Content-Security-Policy has a line break/),
    ).toBeInTheDocument();
    expect(screen.getByText(/^The value of X-Team has characters.* the status 500/)).toBeVisible();
    expect(
      screen.getByText('Enabled, mode=block, with a report URI: https://www.example.com/r'),
    ).toBeInTheDocument();
  });

  it('should say that a managed policy has no form', async () => {
    const managed = { ...detailOf(cacheSettings), isManaged: true };
    mockApi({ [`${CACHE_API}/${CACHING_OPTIMIZED}`]: { body: { cachePolicy: managed } } });
    renderApp(`${CACHE_PAGE}/${CACHING_OPTIMIZED}/edit`);

    expect(await screen.findByText(/^A managed policy can't be changed/)).toBeInTheDocument();
  });

  it('should show the headers of a response headers policy', async () => {
    mockApi({
      [`${HEADERS_API}/${OWN_ID}`]: { body: { responseHeadersPolicy: detailOf(headersSettings) } },
    });
    renderApp(`${HEADERS_PAGE}/${OWN_ID}`);

    expect(await screen.findByText('https://www.example.com')).toBeInTheDocument();
    expect(screen.getByText('DENY (origin override)')).toBeInTheDocument();
    expect(screen.getByText('nosniff')).toBeInTheDocument();
    expect(screen.getByText('X-Shop: open')).toBeInTheDocument();
    expect(screen.getByText('Sampling rate 100')).toBeInTheDocument();
  });

  it('should say that the policy is not there', async () => {
    mockApi({
      [`${CACHE_API}/gone`]: { status: 404, body: errorBody('NoSuchCachePolicy', 'Not there.') },
    });
    renderApp(`${CACHE_PAGE}/gone`);

    expect(await screen.findByText('Cache policy not found')).toBeInTheDocument();
  });
});

describe('the form of a cache policy', () => {
  it('should say that a policy without a cache has settings for one', async () => {
    mockApi({});
    renderApp(`${CACHE_PAGE}/create`);
    const user = userEvent.setup();
    const hint = /^With 0 for all three, CloudFront doesn't cache/;

    for (const name of [/^Minimum TTL/, /^Maximum TTL/, /^Default TTL/]) {
      const field = await screen.findByRole('textbox', { name });
      await user.clear(field);
      await user.type(field, '0');
    }
    expect(screen.getByText(hint)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Gzip' }));
    await user.click(screen.getByRole('checkbox', { name: 'Brotli' }));

    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });

  it('should create a policy with the defaults of the console', async () => {
    const fetchMock = mockApi({
      [CACHE_API]: { body: { cachePolicies: [] } },
      [`POST ${CACHE_API}`]: { status: 201, body: { cachePolicy: { id: 'new' } } },
    });
    renderApp(`${CACHE_PAGE}/create`);
    const user = userEvent.setup();

    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'shop-cache');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByText('Cache policy shop-cache was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CACHE_API)).toEqual([
      {
        name: 'shop-cache',
        description: '',
        minTtl: 1,
        defaultTtl: 86400,
        maxTtl: 31536000,
        headers: NONE,
        queryStrings: NONE,
        cookies: NONE,
        supportsGzip: true,
        supportsBrotli: true,
      },
    ]);
  });

  it('should check the fields before it saves', async () => {
    const fetchMock = mockApi({});
    renderApp(`${CACHE_PAGE}/create`);
    const user = userEvent.setup();

    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'shop cache');
    await user.clear(screen.getByRole('textbox', { name: /^Maximum TTL/ }));
    await user.type(screen.getByRole('textbox', { name: /^Maximum TTL/ }), '10');
    await choose(user, /^Headers/, /^Include the following headers/);
    await user.type(screen.getByRole('textbox', { name: /^Header names/ }), 'Accept{Enter}accept');
    await choose(user, /^Cookies/, /^Include specified cookies/);
    await user.type(screen.getByRole('textbox', { name: /^Cookie names/ }), 'user_*');
    expect(screen.getByText(/matches no cookie here/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(screen.getByText(/^Enter a name with up to 128 letters/)).toBeInTheDocument();
    expect(screen.getByText(/^Enter a value from the minimum to the maximum/)).toBeInTheDocument();
    expect(screen.getByText('Enter each header only once.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CACHE_API)).toEqual([]);
  });

  it('should send only the change and keep what the form would refuse', async () => {
    const stored: CachePolicySettings = {
      ...cacheSettings,
      cookies: { behavior: 'whitelist', names: ['two words', '*'] },
    };
    const path = `${CACHE_API}/${OWN_ID}`;
    const fetchMock = mockApi({
      [path]: { body: { cachePolicy: detailOf(stored) } },
      [`PUT ${path}`]: { status: 204 },
    });
    renderApp(`${CACHE_PAGE}/${OWN_ID}/edit`);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('checkbox', { name: 'Brotli' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Cache policy shop-cache was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      { ...stored, supportsBrotli: true, loaded: stored },
    ]);
  });

  it('should drop the names of a setting that takes none', async () => {
    const path = `${CACHE_API}/${OWN_ID}`;
    const fetchMock = mockApi({
      [path]: { body: { cachePolicy: detailOf(cacheSettings) } },
      [`PUT ${path}`]: { status: 204 },
    });
    renderApp(`${CACHE_PAGE}/${OWN_ID}/edit`);
    const user = userEvent.setup();
    await screen.findByRole('textbox', { name: /^Query string names/ });

    await choose(user, /^Query strings/, /^All$/);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Cache policy shop-cache was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toMatchObject([
      { queryStrings: { behavior: 'all', names: [] } },
    ]);
  });

  it('should name what a second save replaces, and keep the other changes', async () => {
    const path = `${CACHE_API}/${OWN_ID}`;
    const changed = { ...cacheSettings, maxTtl: 900, description: 'Changed elsewhere' };
    const fetchMock = mockPolicyChangedElsewhere(path, 'cachePolicy', cacheSettings, changed);
    renderApp(`${CACHE_PAGE}/${OWN_ID}/edit`);
    const user = userEvent.setup();
    const defaultTtl = await screen.findByRole('textbox', { name: /^Default TTL/ });
    await user.clear(defaultTtl);
    await user.type(defaultTtl, '120');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Maximum TTL: 900 seconds')).toBeInTheDocument();
    expect(screen.queryByText(/^Description: /)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: /^Description/ })).toHaveValue(
        'Changed elsewhere',
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Cache policy shop-cache was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)[1]).toEqual({
      ...changed,
      defaultTtl: 120,
      maxTtl: 600,
      loaded: changed,
    });
  });
});

describe('the form of an origin request policy', () => {
  it('should add headers of CloudFront to those of the viewer', async () => {
    const fetchMock = mockApi({
      [REQUEST_API]: { body: { originRequestPolicies: [] } },
      [`POST ${REQUEST_API}`]: { status: 201, body: { originRequestPolicy: { id: 'new' } } },
    });
    renderApp(`${REQUEST_PAGE}/create`);
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'shop-request');
    await choose(user, /^Headers/, /^All viewer headers and the following CloudFront headers/);
    const names = screen.getByRole('textbox', { name: /^Header names/ });

    await user.type(names, 'Accept');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText(/^Enter only headers of CloudFront/)).toBeInTheDocument();
    await user.clear(names);
    await user.type(names, 'CloudFront-Viewer-Country');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await screen.findByText('Origin request policy shop-request was created.');
    expect(getRequestBodies(fetchMock, 'POST', REQUEST_API)).toEqual([
      {
        ...requestSettings,
        headers: {
          behavior: 'allViewerAndWhitelistCloudFront',
          names: ['CloudFront-Viewer-Country'],
        },
        queryStrings: NONE,
      },
    ]);
  });
});

describe('the form of a response headers policy', () => {
  it('should create a policy with the headers that are switched on', async () => {
    const fetchMock = mockApi({
      [HEADERS_API]: { body: { responseHeadersPolicies: [] } },
      [`POST ${HEADERS_API}`]: { status: 201, body: { responseHeadersPolicy: { id: 'new' } } },
    });
    renderApp(`${HEADERS_PAGE}/create`);
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'shop-headers');

    await user.click(screen.getByRole('checkbox', { name: 'Configure CORS' }));
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Access-Control-Allow-Origin' })).getByRole(
        'radio',
        { name: 'Customize' },
      ),
    );
    await user.type(screen.getByRole('textbox', { name: /^Origins/ }), 'https://*.example.com');
    expect(screen.getByText(/allows no site here/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'X-Frame-Options' }));
    await user.click(screen.getByRole('checkbox', { name: 'Origin override for X-Frame-Options' }));
    await user.click(screen.getByRole('checkbox', { name: 'X-XSS-Protection' }));
    await choose(user, /^Protection/, /^Enabled, with a report URI/);
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText('Enter the URI that gets the reports.')).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'Report URI' }),
      'https://www.example.com/r',
    );
    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.type(screen.getByRole('textbox', { name: /^Header name 1/ }), 'X-Shop');
    await user.click(screen.getByRole('checkbox', { name: 'Enable the Server-Timing header' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await screen.findByText('Response headers policy shop-headers was created.');
    expect(getRequestBodies(fetchMock, 'POST', HEADERS_API)).toEqual([
      {
        name: 'shop-headers',
        description: '',
        cors: {
          allowedOrigins: ['https://*.example.com'],
          allowedHeaders: ['*'],
          allowedMethods: ['ALL'],
          exposedHeaders: [],
          maxAge: 600,
          allowsCredentials: false,
          overridesOrigin: true,
        },
        strictTransportSecurity: null,
        contentTypeOptions: null,
        frameOptions: { option: 'SAMEORIGIN', overridesOrigin: false },
        xssProtection: {
          isEnabled: true,
          blocks: false,
          reportUri: 'https://www.example.com/r',
          overridesOrigin: true,
        },
        referrerPolicy: null,
        contentSecurityPolicy: null,
        customHeaders: [{ name: 'X-Shop', value: '', overridesOrigin: true }],
        removedHeaders: [],
        serverTiming: { isEnabled: true, samplingRate: 100 },
      },
    ]);
  });

  it('should keep the headers that an edit leaves alone as they are stored', async () => {
    const path = `${HEADERS_API}/${OWN_ID}`;
    const stored: ResponseHeadersPolicySettings = {
      ...headersSettings,
      customHeaders: [
        { name: 'X Shop', value: ' two  blanks ', overridesOrigin: false },
        { name: 'x shop', value: '', overridesOrigin: true },
      ],
    };
    const fetchMock = mockApi({
      [path]: { body: { responseHeadersPolicy: detailOf(stored) } },
      [`PUT ${path}`]: { status: 204 },
    });
    renderApp(`${HEADERS_PAGE}/${OWN_ID}/edit`);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('checkbox', { name: 'X-Frame-Options' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Response headers policy shop-headers was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      { ...stored, frameOptions: null, loaded: stored },
    ]);
  });
});

describe('header values in the form of a response headers policy', () => {
  const path = `${HEADERS_API}/${OWN_ID}`;
  const brokenHeader = { name: 'X-Team', value: 'Gr\u00fcn', overridesOrigin: false };

  async function openForm(settings: ResponseHeadersPolicySettings) {
    const fetchMock = mockApi({
      [path]: { body: { responseHeadersPolicy: detailOf(settings) } },
      [`PUT ${path}`]: { status: 204 },
    });
    renderApp(`${HEADERS_PAGE}/${OWN_ID}/edit`);
    await screen.findByRole('heading', { name: 'Edit response headers policy' });
    return { fetchMock, user: userEvent.setup() };
  }

  async function save(user: UserEvent): Promise<void> {
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
  }

  it('should send a content security policy of several lines on one line', async () => {
    const { fetchMock, user } = await openForm(headersSettings);

    await user.click(screen.getByRole('checkbox', { name: 'Content-Security-Policy' }));
    const field = screen.getByRole('textbox', { name: /^Content security policy/ });
    await user.type(field, "default-src 'self';{enter}  img-src *;{enter}");
    await save(user);

    await screen.findByText('Response headers policy shop-headers was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      expect.objectContaining({
        contentSecurityPolicy: {
          policy: "default-src 'self'; img-src *;",
          overridesOrigin: true,
        },
      }),
    ]);
  });

  it.each([
    ['inside', "default-src 'self';\nimg-src *;", "default-src 'self'; img-src *;"],
    ['at the end', 'img-src *;\n', 'img-src *;'],
  ])('should repair a stored policy with a line break %s', async (_place, policy, repaired) => {
    const stored: ResponseHeadersPolicySettings = {
      ...headersSettings,
      contentSecurityPolicy: { policy, overridesOrigin: true },
    };
    const { fetchMock, user } = await openForm(stored);

    const field = screen.getByRole('textbox', { name: /^Content security policy/ });
    fireEvent.change(field, { target: { value: repaired } });
    expect(screen.queryByText(/^The value of Content-Security-Policy/)).not.toBeInTheDocument();
    await save(user);

    await screen.findByText('Response headers policy shop-headers was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      {
        ...stored,
        contentSecurityPolicy: { policy: repaired, overridesOrigin: true },
        loaded: stored,
      },
    ]);
  });

  it('should repair line breaks in the lists and in the other headers', async () => {
    const stored: ResponseHeadersPolicySettings = {
      ...headersSettings,
      cors: { ...headersSettings.cors!, allowedOrigins: ['https://www.example.com\n'] },
      xssProtection: {
        isEnabled: true,
        blocks: false,
        reportUri: 'https://www.example.com/report\n',
        overridesOrigin: true,
      },
      customHeaders: [{ name: 'X-Shop\n', value: 'open', overridesOrigin: false }],
      removedHeaders: ['X-Powered-By\n', 'Server'],
    };
    const { fetchMock, user } = await openForm(stored);

    const repairs: [name: RegExp, text: string][] = [
      [/^Origins/, 'https://www.example.com'],
      [/^Report/, 'https://www.example.com/report'],
      [/^Header name 1/, 'X-Shop'],
      [/^Headers to remove/, 'X-Powered-By\nServer'],
    ];
    for (const [name, text] of repairs) {
      const field = screen.getByRole('textbox', { name });
      await user.clear(field);
      await user.click(field);
      await user.paste(text);
    }
    await save(user);

    await screen.findByText('Response headers policy shop-headers was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      {
        ...stored,
        cors: { ...stored.cors, allowedOrigins: ['https://www.example.com'] },
        xssProtection: { ...stored.xssProtection, reportUri: 'https://www.example.com/report' },
        customHeaders: [{ name: 'X-Shop', value: 'open', overridesOrigin: false }],
        removedHeaders: ['X-Powered-By', 'Server'],
        loaded: stored,
      },
    ]);
  });

  it('should refuse characters that a header can not have', async () => {
    const { fetchMock, user } = await openForm(headersSettings);

    await user.click(screen.getByRole('checkbox', { name: 'Content-Security-Policy' }));
    const field = screen.getByRole('textbox', { name: /^Content security policy/ });
    await user.type(field, 'img-src caf\u00e9.example.com');
    await user.type(screen.getByRole('textbox', { name: /^Header value 1/ }), '\u00e9');
    await save(user);

    expect(screen.getAllByText(/^A header can have only ASCII characters/)).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([]);
  });

  it('should save another change next to stored values that it would refuse', async () => {
    const stored: ResponseHeadersPolicySettings = {
      ...headersSettings,
      cors: { ...headersSettings.cors!, allowedOrigins: ['https://www.example.com/path'] },
      contentSecurityPolicy: { policy: "default-src 'self';\nimg-src *;", overridesOrigin: true },
      customHeaders: [brokenHeader],
    };
    const { fetchMock, user } = await openForm(stored);
    expect(screen.getByText(/^The value of X-Team has characters/)).toBeInTheDocument();
    expect(screen.getByText(/^The value of Content-Security-Policy has a line/)).toBeVisible();

    await user.click(screen.getByRole('checkbox', { name: 'Access-Control-Allow-Credentials' }));
    await user.click(
      screen.getByRole('checkbox', { name: 'Origin override for Content-Security-Policy' }),
    );
    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.type(screen.getByRole('textbox', { name: /^Header name 2/ }), 'X-Shop');
    await save(user);

    await screen.findByText('Response headers policy shop-headers was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      {
        ...stored,
        cors: { ...stored.cors, allowsCredentials: true },
        contentSecurityPolicy: { ...stored.contentSecurityPolicy, overridesOrigin: false },
        customHeaders: [brokenHeader, { name: 'X-Shop', value: '', overridesOrigin: true }],
        loaded: stored,
      },
    ]);
  });

  it('should clear what a change of the protection hides', async () => {
    const stored: ResponseHeadersPolicySettings = {
      ...headersSettings,
      xssProtection: {
        isEnabled: true,
        blocks: true,
        reportUri: 'https://www.example.com/r',
        overridesOrigin: true,
      },
    };
    const { fetchMock, user } = await openForm(stored);
    expect(screen.getByText(/^The header also has the report URI/)).toBeInTheDocument();

    await choose(user, /^Protection/, /^Enabled$/);
    await save(user);

    await screen.findByText('Response headers policy shop-headers was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      expect.objectContaining({
        xssProtection: { isEnabled: true, blocks: false, reportUri: null, overridesOrigin: true },
      }),
    ]);
  });

  it('should check the limits of CloudFront', async () => {
    const customHeaders = Array.from({ length: 10 }, (_item, index) => ({
      name: `X-Shop-${index}`,
      value: '',
      overridesOrigin: true,
    }));
    const { user } = await openForm({ ...headersSettings, customHeaders });

    expect(screen.getByRole('button', { name: 'Add header' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.type(
      screen.getByRole('textbox', { name: /^Headers to remove/ }),
      '{enter}content-length',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Strict-Transport-Security' }));
    await user.type(screen.getByRole('textbox', { name: /^Max age/ }), '00');
    await save(user);

    expect(
      screen.getByText("CloudFront doesn't let a policy remove content-length."),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Enter a whole number of seconds up to 2147483647/)).toBeVisible();
  });
});

describe('the policies in the form of a behavior', () => {
  it('should lead to the pages of the policies and read the list again', async () => {
    let options = POLICY_OPTIONS;
    mockCloudFront({ '/api/cloudfront/policy-options': () => ({ body: options }) });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/create`);
    const user = userEvent.setup();

    expect(await screen.findByRole('link', { name: /^Create cache policy/ })).toHaveAttribute(
      'href',
      `${CACHE_PAGE}/create`,
    );
    expect(screen.queryByRole('link', { name: /^View origin request/ })).not.toBeInTheDocument();
    await choose(user, /^Cache policy/, /^shop-cache/);
    expect(screen.getByRole('link', { name: /^View cache policy/ })).toHaveAttribute(
      'href',
      `${CACHE_PAGE}/${OWN_ID}`,
    );
    options = {
      ...POLICY_OPTIONS,
      cachePolicies: [
        ...POLICY_OPTIONS.cachePolicies,
        { id: 'new', name: 'shop-new', description: null, isManaged: false },
      ],
    };
    await user.click(screen.getByRole('button', { name: 'Refresh the list for cache policy' }));

    await choose(user, /^Cache policy/, /^shop-new/);
    expect(screen.getByRole('button', { name: /^Cache policy/ })).toHaveTextContent('shop-new');
  });
});
