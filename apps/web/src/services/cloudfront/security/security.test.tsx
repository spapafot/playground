import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  DISTRIBUTION_API,
  DISTRIBUTION_PATH,
  mockChangedElsewhere,
  mockCloudFront,
  sampleDistribution,
} from '../cloudfront-test-data';

const WEB_ACL_API = `${DISTRIBUTION_API}/web-acl`;
const PROTECTIONS_API = `${DISTRIBUTION_API}/protections`;
const ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:global/webacl';
const FRONT = `${ACL_ARN}/front/1`;
const BACK = `${ACL_ARN}/back/2`;
const TAB = `${DISTRIBUTION_PATH}?tab=security`;
const FORM = `${DISTRIBUTION_PATH}/security/edit`;

const NO_PROTECTIONS = { webAcl: null, states: null, ruleCount: 0 };
const routes = {
  [PROTECTIONS_API]: { body: { protections: NO_PROTECTIONS } },
  '/api/waf/web-acls/options?scope=CLOUDFRONT': {
    body: {
      webAcls: [
        { arn: FRONT, name: 'front', description: null },
        { arn: BACK, name: 'back', description: 'For the shop' },
      ],
    },
  },
};
const withWebAcl = { ...sampleDistribution, webAclArn: FRONT };

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

/** The value next to a label of the page. */
async function valueOf(label: string): Promise<HTMLElement> {
  return (await screen.findByText(label)).closest('dt')?.nextElementSibling as HTMLElement;
}

describe('the web ACL on the Security tab', () => {
  it('should say what each protection does and lead to the web ACL', async () => {
    mockCloudFront({
      ...routes,
      [PROTECTIONS_API]: {
        body: {
          protections: {
            webAcl: { arn: FRONT, name: 'front' },
            states: { core: 'on', ddos: 'off', rateLimiting: 'counting', sql: 'off' },
            ruleCount: 1,
          },
        },
      },
    });

    renderApp(TAB);

    expect(await valueOf('Core protections')).toHaveTextContent('Enabled');
    expect(await valueOf('Rate limiting')).toHaveTextContent('Monitor mode');
    expect(await valueOf('SQL protections')).toHaveTextContent('Not enabled');
    expect(await valueOf('Protection pack (web ACL)')).toHaveTextContent('front1 rule');
    expect(screen.getByRole('link', { name: 'front' })).toHaveAttribute(
      'href',
      '/waf/web-acls?webAcl=global%2Ffront%2F1',
    );
  });

  it('should name a web ACL that AWS WAF does not have', async () => {
    mockCloudFront({
      ...routes,
      [PROTECTIONS_API]: {
        body: {
          protections: { webAcl: { arn: 'old', name: 'old' }, states: null, ruleCount: 0 },
        },
      },
    });

    renderApp(TAB);

    expect(await valueOf('Protection pack (web ACL)')).toHaveTextContent('old (not in AWS WAF)');
  });

  it('should offer another try when the protections cannot be read', async () => {
    let isBroken = true;
    mockCloudFront({
      ...routes,
      [PROTECTIONS_API]: () =>
        isBroken
          ? { status: 500, body: errorBody('Busy', 'Too busy') }
          : { body: { protections: NO_PROTECTIONS } },
    });
    renderApp(TAB);

    expect(await screen.findByText('Failed to load the protections')).toBeInTheDocument();
    isBroken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await valueOf('Core protections')).toHaveTextContent('Not enabled');
  });
});

describe('EditProtectionsPage', () => {
  it('should create a WAF configuration in monitor mode', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCloudFront({ ...routes, [`PUT ${WEB_ACL_API}`]: { status: 204 } });
    renderApp(TAB);
    await user.click(await screen.findByRole('button', { name: 'Enable/Disable protections' }));

    expect(
      await screen.findByRole('radio', { name: /^Do not enable security protections/ }),
    ).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Enable security protections/ }));
    expect(screen.getByText(/One rule only counts here/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /^Use monitor mode/ }));
    await submit();

    expect(await screen.findByText('Web ACL of shop was updated.')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Security' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(getRequestBodies(fetchMock, 'PUT', WEB_ACL_API)).toEqual([
      { choice: { kind: 'recommended', isMonitoring: true }, loaded: null },
    ]);
  });

  it('should show the stored web ACL and take it off', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCloudFront(
      { ...routes, [`PUT ${WEB_ACL_API}`]: { status: 204 } },
      withWebAcl,
    );
    renderApp(FORM);

    expect(
      await screen.findByRole('radio', { name: /^Use existing WAF configuration/ }),
    ).toBeChecked();
    expect(screen.getByRole('button', { name: /^Protection pack/ })).toHaveTextContent('front');
    await user.click(screen.getByRole('radio', { name: /^Do not enable security protections/ }));
    await submit();

    await screen.findByText('Web ACL of shop was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', WEB_ACL_API)).toEqual([
      { choice: { kind: 'none' }, loaded: FRONT },
    ]);
  });

  it('should send nothing without a change, also with a web ACL that is gone', async () => {
    const fetchMock = mockCloudFront(routes, { ...sampleDistribution, webAclArn: 'old-id' });
    renderApp(FORM);

    expect(await screen.findByRole('button', { name: /^Protection pack/ })).toHaveTextContent(
      'old-id',
    );
    await submit();

    expect(await screen.findByRole('tab', { name: 'Security' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', WEB_ACL_API)).toEqual([]);
  });

  it('should name the web ACL that WAF set meanwhile, and replace it on a second save', async () => {
    const user = userEvent.setup();
    const fetchMock = mockChangedElsewhere('/web-acl', withWebAcl, sampleDistribution, routes);
    renderApp(FORM);

    await user.click(await screen.findByRole('radio', { name: /^Enable security protections/ }));
    await user.click(screen.getByRole('radio', { name: /^Use existing WAF configuration/ }));
    await user.click(screen.getByRole('button', { name: /^Protection pack/ }));
    await user.click(await screen.findByRole('option', { name: /back/ }));
    await submit();

    expect(await screen.findByText(/Protection pack \(web ACL\): front/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Protection pack/ })).toHaveTextContent('back');
    await submit();

    await screen.findByText('Web ACL of shop was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', WEB_ACL_API)[1]).toEqual({
      choice: { kind: 'existing', arn: BACK },
      loaded: FRONT,
    });
  });
});

describe('the geographic restrictions', () => {
  const GEO_API = `${DISTRIBUTION_API}/geo-restriction`;
  const GEO_FORM = `${DISTRIBUTION_PATH}/restrictions/edit`;
  const blocked = {
    ...sampleDistribution,
    geoRestriction: { type: 'blacklist' as const, countries: ['GR', 'CY'] },
  };

  it('should stand on the Security tab, open when there are some', async () => {
    mockCloudFront(routes, blocked);

    renderApp(TAB);

    expect(await valueOf('Type')).toHaveTextContent('Block list');
    expect(await valueOf('Countries')).toHaveTextContent('Greece - GR, Cyprus - CY');
    expect(screen.getByRole('button', { name: /^CloudFront geographic/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('should need a country, and send the list with what was stored', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCloudFront({ ...routes, [`PUT ${GEO_API}`]: { status: 204 } });
    renderApp(TAB);
    await user.click(await screen.findByRole('button', { name: /^CloudFront geographic/ }));
    await user.click(await screen.findByRole('link', { name: 'Edit geographic restrictions' }));

    await user.click(await screen.findByRole('radio', { name: /^Allow list/ }));
    await submit();
    expect(screen.getByText('Choose at least one country.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Countries/ }));
    await user.click(await screen.findByRole('option', { name: 'Greece - GR' }));
    expect(screen.queryByRole('option', { name: /Kosovo/ })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await submit();

    expect(await screen.findByText('Geographic restriction of shop was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', GEO_API)).toEqual([
      { type: 'whitelist', countries: ['GR'], loaded: { type: 'none', countries: [] } },
    ]);
  });

  it('should send no countries when the restriction is turned off', async () => {
    const fetchMock = mockCloudFront({ ...routes, [`PUT ${GEO_API}`]: { status: 204 } }, blocked);
    renderApp(GEO_FORM);

    await userEvent.click(await screen.findByRole('radio', { name: /^No restrictions/ }));
    await submit();

    await screen.findByText('Geographic restriction of shop was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', GEO_API)).toEqual([
      { type: 'none', countries: [], loaded: blocked.geoRestriction },
    ]);
  });

  it('should name the countries that were chosen elsewhere meanwhile', async () => {
    const fetchMock = mockChangedElsewhere('/geo-restriction', blocked, sampleDistribution, routes);
    const user = userEvent.setup();
    renderApp(GEO_FORM);

    await user.click(await screen.findByRole('radio', { name: /^Allow list/ }));
    await user.click(screen.getByRole('button', { name: /^Countries/ }));
    await user.click(await screen.findByRole('option', { name: 'France - FR' }));
    await user.keyboard('{Escape}');
    await submit();

    expect(await screen.findByText('Restriction type: Block list')).toBeInTheDocument();
    expect(screen.getByText('Countries: Greece - GR, Cyprus - CY')).toBeInTheDocument();
    await submit();

    await screen.findByText('Geographic restriction of shop was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', GEO_API)[1]).toEqual({
      type: 'whitelist',
      countries: ['FR'],
      loaded: blocked.geoRestriction,
    });
  });
});
