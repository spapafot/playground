import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  ALL_VIEWER_EXCEPT_HOST,
  BUCKET_DOMAIN,
  CACHING_DISABLED,
  CACHING_OPTIMIZED,
  DISTRIBUTION_ID,
  LOAD_BALANCER_DOMAIN,
  mockCloudFront,
  WEBSITE_DOMAIN,
} from '../cloudfront-test-data';
import type { CreateDistributionInput } from '../cloudfront-types';

const LIST = '/api/cloudfront/distributions';
const FUNCTION_DOMAIN = 'abc123.lambda-url.us-east-1.on.aws';
const created = {
  [`POST ${LIST}`]: { status: 201, body: { distribution: { id: DISTRIBUTION_ID } } },
};

/** Opens the wizard and goes to the step with the origin. */
async function openOriginStep(): Promise<UserEvent> {
  const user = userEvent.setup();
  renderApp('/cloudfront/distributions/create');
  await user.type(await screen.findByRole('textbox', { name: /^Distribution name/ }), 'shop');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  return user;
}

/** From the step with the origin. */
async function openReview(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('radio', { name: /^Do not enable security protections/ });
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

async function finish(user: UserEvent): Promise<void> {
  await openReview(user);
  await user.click(await screen.findByRole('button', { name: 'Create distribution' }));
}

describe('CreateDistributionPage', () => {
  it('should create a distribution for a private bucket with the recommended settings', async () => {
    const fetchMock = mockCloudFront(created);
    const user = await openOriginStep();

    await user.click(screen.getByRole('combobox', { name: /^S3 origin/ }));
    await user.click(await screen.findByRole('option', { name: /shop-site/ }));
    await openReview(user);
    expect(await screen.findByText(/Because you granted CloudFront access/)).toBeInTheDocument();
    expect(await screen.findByText('CachingOptimized')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    expect(await screen.findByText('Distribution shop was created.')).toBeInTheDocument();
    expect(await screen.findByText('Details')).toBeInTheDocument();
    const [input] = getRequestBodies(fetchMock, 'POST', LIST) as CreateDistributionInput[];
    expect(input).toMatchObject({
      name: 'shop',
      grantsOriginAccess: true,
      origin: {
        id: BUCKET_DOMAIN,
        kind: 's3',
        domainName: BUCKET_DOMAIN,
        originAccessControlId: null,
        protocolPolicy: null,
        connectionAttempts: 3,
      },
      behavior: {
        pathPattern: null,
        targetOriginId: BUCKET_DOMAIN,
        cachePolicyId: CACHING_OPTIMIZED,
        allowedMethods: ['GET', 'HEAD'],
      },
      webAcl: { kind: 'none' },
    });
  });

  it('should cache nothing for a load balancer, and connect to it over HTTP', async () => {
    const fetchMock = mockCloudFront(created);
    const user = await openOriginStep();

    await user.click(screen.getByRole('radio', { name: /^Elastic Load Balancer/ }));
    await user.click(screen.getByRole('combobox', { name: /^Elastic Load Balancing origin/ }));
    await user.click(await screen.findByRole('option', { name: /shop-lb/ }));
    expect(screen.queryByRole('checkbox', { name: /^Allow private/ })).not.toBeInTheDocument();
    await finish(user);

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({
      grantsOriginAccess: false,
      origin: { kind: 'custom', domainName: LOAD_BALANCER_DOMAIN, protocolPolicy: 'http-only' },
      behavior: {
        cachePolicyId: CACHING_DISABLED,
        originRequestPolicyId: ALL_VIEWER_EXCEPT_HOST,
        allowedMethods: ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'],
      },
    });
  });

  it('should send what the user customized, and nothing of it after going back', async () => {
    const fetchMock = mockCloudFront(created);
    const user = await openOriginStep();

    await user.type(screen.getByRole('combobox', { name: /^S3 origin/ }), BUCKET_DOMAIN);
    await user.click(screen.getByRole('radio', { name: 'Customize origin settings' }));
    const attempts = screen.getByRole('textbox', { name: /^Connection attempts/ });
    await user.clear(attempts);
    await user.type(attempts, '9');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Enter a whole number from 1 to 3.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Use recommended origin settings' }));
    await user.click(screen.getByRole('radio', { name: 'Customize cache settings' }));
    await user.click(screen.getByRole('radio', { name: 'HTTPS only' }));
    await finish(user);

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({
      origin: { connectionAttempts: 3 },
      // The console starts the customized settings with this policy, for every type of origin
      behavior: { viewerProtocolPolicy: 'https-only', cachePolicyId: CACHING_DISABLED },
    });
  });

  it('should review and send customized settings, also after a step back', async () => {
    const fetchMock = mockCloudFront(created);
    const user = await openOriginStep();
    const enter = async (name: RegExp, value: string) => {
      await user.clear(screen.getByRole('textbox', { name }));
      await user.type(screen.getByRole('textbox', { name }), value);
    };

    await user.click(screen.getByRole('radio', { name: /^Other/ }));
    await user.click(screen.getByRole('combobox', { name: /^Custom origin/ }));
    await user.paste(LOAD_BALANCER_DOMAIN);
    await user.click(screen.getByRole('radio', { name: 'Customize origin settings' }));
    await user.click(screen.getByRole('radio', { name: 'Match viewer' }));
    await enter(/^HTTPS port/, '8443');
    await enter(/^Keep-alive timeout/, '20');
    await user.click(screen.getByRole('radio', { name: 'TLSv1.1' }));
    await user.click(screen.getByRole('radio', { name: /^IPv6-only/ }));
    await user.click(screen.getByRole('radio', { name: 'Customize cache settings' }));
    await user.click(screen.getByRole('radio', { name: 'GET, HEAD, OPTIONS' }));
    await user.click(screen.getByRole('checkbox', { name: /OPTIONS/ }));
    await openReview(user);
    for (const text of ['8443', '20', 'TLSv1.1', 'IPv6-only', 'HTTP/1.1']) {
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
    expect(screen.getAllByText('GET, HEAD, OPTIONS')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Edit origin' }));
    expect(screen.getByRole('textbox', { name: /^HTTPS port/ })).toHaveValue('8443');
    await enter(/^Connection attempts/, '2');
    await finish(user);

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({
      origin: {
        protocolPolicy: 'match-viewer',
        httpsPort: 8443,
        keepAliveTimeout: 20,
        sslProtocols: ['TLSv1.2', 'TLSv1.1'],
        ipAddressType: 'ipv6',
        connectionAttempts: 2,
      },
      behavior: { cachedMethods: ['GET', 'HEAD', 'OPTIONS'], originRequestPolicyId: null },
    });
  });

  it('should make an access control only for a domain that can have one', async () => {
    const fetchMock = mockCloudFront(created);
    const user = await openOriginStep();
    const enterDomain = async (label: RegExp, domainName: string) => {
      await user.clear(screen.getByRole('combobox', { name: label }));
      await user.click(screen.getByRole('combobox', { name: label }));
      await user.paste(domainName);
    };

    await user.click(screen.getByRole('radio', { name: /^Lambda function URL/ }));
    await enterDomain(/^Lambda function URL origin/, FUNCTION_DOMAIN);
    expect(
      screen.getByRole('checkbox', { name: /^Allow private Lambda function access/ }),
    ).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Other/ }));
    await enterDomain(/^Custom origin/, FUNCTION_DOMAIN);
    await enterDomain(/^Custom origin/, LOAD_BALANCER_DOMAIN);
    expect(screen.queryByRole('checkbox', { name: /^Allow private/ })).not.toBeInTheDocument();
    await finish(user);

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({
      grantsOriginAccess: false,
      origin: { kind: 'custom', originAccessControlId: null },
    });
  });

  it('should offer the website endpoint, which speaks only HTTP and needs no access', async () => {
    const fetchMock = mockCloudFront(created);
    const user = await openOriginStep();

    await user.type(screen.getByRole('combobox', { name: /^S3 origin/ }), BUCKET_DOMAIN);
    await user.click(await screen.findByRole('button', { name: 'Use website endpoint' }));
    expect(screen.queryByRole('checkbox', { name: /^Allow private/ })).not.toBeInTheDocument();
    await finish(user);

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({
      grantsOriginAccess: false,
      origin: { kind: 'custom', domainName: WEBSITE_DOMAIN, protocolPolicy: 'http-only' },
    });
  });

  it('should warn about a domain that nothing in the emulator answers for', async () => {
    mockCloudFront();
    const user = await openOriginStep();

    await user.click(screen.getByRole('radio', { name: /^Other/ }));
    await user.type(screen.getByRole('combobox', { name: /^Custom origin/ }), 'www.example.com');

    expect(await screen.findByText(/the distribution will answer 502/)).toBeInTheDocument();
  });

  it('should need a name and an origin, and keep the tags open while one is corrected', async () => {
    const fetchMock = mockCloudFront(created);
    const user = userEvent.setup();
    renderApp('/cloudfront/distributions/create');

    await user.click(await screen.findByRole('button', { name: 'Tags - optional' }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'Name');
    const tags = screen.getByRole('button', { name: 'Tags - optional' });
    await user.click(tags);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Enter a name with up to 256 characters.')).toBeInTheDocument();
    expect(screen.getByText('The distribution name is stored in this tag.')).toBeVisible();
    expect(tags).toHaveAttribute('aria-expanded', 'true');
    await user.clear(screen.getByRole('textbox', { name: 'Key' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
    expect(tags).toHaveAttribute('aria-expanded', 'true');
    await user.type(screen.getByRole('textbox', { name: /^Distribution name/ }), 'shop');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Choose an origin, or enter its domain name.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByRole('button', { name: 'Tags - optional' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(screen.getByRole('combobox', { name: /^S3 origin/ }), BUCKET_DOMAIN);
    await finish(user);
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({ tags: { team: '' } });
  });

  it('should create a WAF configuration, or use one of the user', async () => {
    const arn = 'arn:aws:wafv2:us-east-1:000000000000:global/webacl/front/1';
    const fetchMock = mockCloudFront({
      ...created,
      '/api/waf/web-acls/options?scope=CLOUDFRONT': {
        body: { webAcls: [{ arn, name: 'front', description: 'For the shop' }] },
      },
    });
    const user = await openOriginStep();
    await user.type(screen.getByRole('combobox', { name: /^S3 origin/ }), BUCKET_DOMAIN);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    await user.click(screen.getByRole('radio', { name: /^Enable security protections/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Use monitor mode/ }));
    await user.click(screen.getByRole('radio', { name: /^Use existing WAF configuration/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Choose a protection pack (web ACL).')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Protection pack \(web ACL\)/ }));
    await user.click(await screen.findByRole('option', { name: /front/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('front')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create distribution' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', LIST)).toHaveLength(1));
    // Without the monitor mode of the other choice
    expect(getRequestBodies(fetchMock, 'POST', LIST)[0]).toMatchObject({
      webAcl: { kind: 'existing', arn },
    });
  });

  it('should keep the input when the create fails', async () => {
    mockCloudFront({
      [`POST ${LIST}`]: {
        status: 400,
        body: errorBody('InvalidArgument', 'The bucket does not exist.'),
      },
    });
    const user = await openOriginStep();

    await user.type(screen.getByRole('combobox', { name: /^S3 origin/ }), BUCKET_DOMAIN);
    await finish(user);

    expect(await screen.findByText('Failed to create distribution')).toBeInTheDocument();
    expect(screen.getByText('The bucket does not exist.')).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByText(BUCKET_DOMAIN)).toBeInTheDocument();
  });
});
