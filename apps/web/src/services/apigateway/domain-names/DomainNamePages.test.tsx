import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createApiSummary, createHttpStage, createRestStage } from '../apigateway-test-data';
import type { CertificateOption } from '../../../components/certificate-options';
import type { DomainNameDetail, DomainNameSummary } from './domain-names-types';

const DOMAIN_NAMES_API = '/api/apigateway/domain-names';
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/0f1e2d3c';
const PENDING_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/9a8b7c6d';

const certificates: CertificateOption[] = [
  { arn: CERTIFICATE_ARN, domainName: '*.example.com', status: 'ISSUED' },
  { arn: PENDING_ARN, domainName: 'new.example.com', status: 'PENDING_VALIDATION' },
];

const restDomain: DomainNameSummary = {
  kind: 'rest',
  key: 'api.example.com',
  domainName: 'api.example.com',
  domainNameId: null,
  arn: 'arn:aws:apigateway:us-east-1::/domainnames/api.example.com',
  endpointType: 'REGIONAL',
  status: 'AVAILABLE',
  apiGatewayDomainName: '127.0.0.1:10601',
  hostedZoneId: 'Z1UJRXOUMOOFQ8',
  securityPolicy: 'TLS_1_2',
  certificateArn: CERTIFICATE_ARN,
  mutualTls: null,
  ownershipVerificationCertificateArn: null,
};

const httpDomain: DomainNameSummary = {
  ...restDomain,
  kind: 'http',
  key: 'web.example.com',
  domainName: 'web.example.com',
  apiGatewayDomainName: '127.0.0.1:10602',
};

const restDetail: DomainNameDetail = {
  ...restDomain,
  policy: null,
  tags: {},
  mappings: [{ id: 'shop', apiId: 'shopid01', apiName: 'shop', stage: 'dev', path: 'shop' }],
};

const httpDetail: DomainNameDetail = { ...httpDomain, policy: null, tags: {}, mappings: [] };

const PRIVATE_POLICY = '{"Version":"2012-10-17","Statement":[]}';
const privateDetail: DomainNameDetail = {
  ...restDetail,
  key: 'in.example.com+abc123',
  domainName: 'in.example.com',
  domainNameId: 'abc123',
  endpointType: 'PRIVATE',
  apiGatewayDomainName: null,
  policy: PRIVATE_POLICY,
  mappings: [],
};
const PRIVATE_DOMAIN_API = `${DOMAIN_NAMES_API}/rest/in.example.com%2Babc123`;

const TRUSTSTORE_URI = 's3://lc-apigw-truststores/truststore.pem';
const mutualTlsDetail: DomainNameDetail = {
  ...httpDetail,
  key: 'mtls.example.com',
  domainName: 'mtls.example.com',
  mutualTls: { truststoreUri: TRUSTSTORE_URI, truststoreVersion: null },
  ownershipVerificationCertificateArn: CERTIFICATE_ARN,
};

function mockDomainNamesApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [DOMAIN_NAMES_API]: { body: { domainNames: [restDomain, httpDomain] } },
    [`${DOMAIN_NAMES_API}/certificates`]: { body: { certificates } },
    [`POST ${DOMAIN_NAMES_API}`]: { status: 201, body: { domainName: httpDomain } },
    [`${DOMAIN_NAMES_API}/rest/api.example.com`]: { body: { domainName: restDetail } },
    [`${DOMAIN_NAMES_API}/http/web.example.com`]: { body: { domainName: httpDetail } },
    [`${DOMAIN_NAMES_API}/http/mtls.example.com`]: { body: { domainName: mutualTlsDetail } },
    [PRIVATE_DOMAIN_API]: { body: { domainName: privateDetail } },
    [`PUT ${PRIVATE_DOMAIN_API}/policy`]: { body: { domainName: privateDetail } },
    [`PUT ${DOMAIN_NAMES_API}/http/mtls.example.com`]: {
      body: { domainName: { ...mutualTlsDetail, mutualTls: null } },
    },
    [`PUT ${DOMAIN_NAMES_API}/rest/api.example.com/mappings/shop`]: {
      body: { mappings: [{ ...restDetail.mappings[0], stage: 'prod', path: '' }] },
    },
    [`POST ${DOMAIN_NAMES_API}/http/web.example.com/mappings`]: {
      status: 201,
      body: { mappings: [] },
    },
    [`DELETE ${DOMAIN_NAMES_API}/http/web.example.com`]: { status: 204 },
    '/api/apigateway/apis': {
      body: {
        apis: [
          createApiSummary('shop', 'REST'),
          createApiSummary('orders', 'HTTP'),
          createApiSummary('chat', 'WEBSOCKET'),
        ],
      },
    },
    '/api/apigateway/rest-apis/shopid01/stages': {
      body: { stages: [createRestStage({ name: 'dev' }), createRestStage({ name: 'prod' })] },
    },
    '/api/apigateway/http-apis/ordersid01/stages': {
      body: { stages: [createHttpStage({ name: '$default' })] },
    },
    ...overrides,
  });
}

const TRUSTSTORE_REFUSAL = {
  status: 400,
  body: {
    error: {
      code: 'InvalidTruststore',
      message: 'Certificate 1 of the truststore is not a valid PEM certificate.',
    },
  },
};

describe('Custom domain names page', () => {
  it('should list the domain names of both API types with their local address', async () => {
    // Arrange
    mockDomainNamesApi();

    // Act
    renderApp('/apigateway/domain-names');

    // Assert
    expect(await screen.findByRole('link', { name: 'api.example.com' })).toHaveAttribute(
      'href',
      '/apigateway/domain-names/rest/api.example.com',
    );
    const httpRow = screen.getByRole('link', { name: 'web.example.com' }).closest('tr');
    expect(within(httpRow as HTMLElement).getByText('HTTP')).toBeInTheDocument();
    expect(within(httpRow as HTMLElement).getByText('127.0.0.1:10602')).toBeInTheDocument();
  });

  it('should delete a domain name and say so after the row is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names');
    await user.click(await screen.findByRole('radio', { name: /web\.example\.com/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete domain name' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Domain name web.example.com was deleted.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url).endsWith('/domain-names/http/web.example.com') && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });
});

describe('Add domain name page', () => {
  it('should refuse a taken name and a missing certificate', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/create');
    await user.type(await screen.findByRole('textbox', { name: 'Domain name' }), 'api.example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));

    // Assert
    expect(
      await screen.findByText('A domain name with this name already exists.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Choose an ACM certificate.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAIN_NAMES_API)).toEqual([]);
  });

  it('should add an HTTP domain name with an issued certificate and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/create');
    await user.click(await screen.findByRole('radio', { name: /HTTP API/ }));
    await user.type(screen.getByRole('textbox', { name: 'Domain name' }), 'www.example.com');
    await user.click(screen.getByRole('button', { name: /ACM certificate/ }));
    expect(await screen.findByRole('option', { name: /new\.example\.com/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Act
    await user.click(screen.getByRole('option', { name: /\*\.example\.com/ }));
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));

    // Assert
    expect(
      await screen.findByText('Successfully added domain name www.example.com.'),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'web.example.com' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAIN_NAMES_API)).toEqual([
      {
        kind: 'http',
        domainName: 'www.example.com',
        endpointType: 'REGIONAL',
        securityPolicy: 'TLS_1_2',
        certificateArn: CERTIFICATE_ARN,
        tags: {},
      },
    ]);
  });

  it('should ask for the truststore and ownership certificate of mutual TLS', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/create');
    await user.type(
      await screen.findByRole('textbox', { name: 'Domain name' }),
      'mtls.example.com',
    );
    await user.click(screen.getByRole('button', { name: /^ACM certificate/ }));
    await user.click(await screen.findByRole('option', { name: /\*\.example\.com/ }));
    await user.click(screen.getByRole('checkbox', { name: /Mutual TLS authentication/ }));

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Truststore URI' }), 'bucket/ca.pem');
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));

    // Assert
    expect(
      await screen.findByText('Enter an S3 URI such as s3://bucket-name/truststore.pem.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Choose an ownership verification certificate.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAIN_NAMES_API)).toEqual([]);
  });

  it('should send the mutual TLS settings of a regional REST domain name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/create');
    await user.type(
      await screen.findByRole('textbox', { name: 'Domain name' }),
      'mtls.example.com',
    );
    await user.click(screen.getByRole('button', { name: /^ACM certificate/ }));
    await user.click(await screen.findByRole('option', { name: /\*\.example\.com/ }));
    await user.click(screen.getByRole('checkbox', { name: /Mutual TLS authentication/ }));
    await user.type(screen.getByRole('textbox', { name: 'Truststore URI' }), TRUSTSTORE_URI);
    await user.type(screen.getByRole('textbox', { name: 'Truststore version' }), 'v2');
    await user.click(screen.getByRole('button', { name: /^Ownership verification certificate/ }));
    await user.click(await screen.findByRole('option', { name: /\*\.example\.com/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));

    // Assert
    expect(await screen.findByText(/Successfully added domain name/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAIN_NAMES_API)).toEqual([
      expect.objectContaining({
        kind: 'rest',
        endpointType: 'REGIONAL',
        mutualTls: { truststoreUri: TRUSTSTORE_URI, truststoreVersion: 'v2' },
        ownershipVerificationCertificateArn: CERTIFICATE_ARN,
      }),
    ]);
  });

  it('should send the resource policy of a private REST domain name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/create');
    await user.type(await screen.findByRole('textbox', { name: 'Domain name' }), 'in.example.com');
    await user.click(screen.getByRole('radio', { name: /Private/ }));
    await user.click(screen.getByRole('button', { name: /ACM certificate/ }));
    await user.click(await screen.findByRole('option', { name: /\*\.example\.com/ }));
    fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: '{"a":1}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));

    // Assert
    expect(await screen.findByText(/Successfully added domain name/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOMAIN_NAMES_API)).toEqual([
      expect.objectContaining({
        kind: 'rest',
        endpointType: 'PRIVATE',
        policy: '{"a":1}',
      }),
    ]);
  });
});

describe('Domain name details page', () => {
  it('should not ask for the domain name again after deleting it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/http/web.example.com');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Domain name web.example.com was deleted.')).toBeInTheDocument();
    await screen.findByRole('heading', { name: /Custom domain names/ });
    const calls = fetchMock.mock.calls.map(
      ([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`,
    );
    const deleteIndex = calls.indexOf(`DELETE ${DOMAIN_NAMES_API}/http/web.example.com`);
    expect(deleteIndex).toBeGreaterThan(-1);
    expect(
      calls.slice(deleteIndex + 1).filter((call) => call.includes('/http/web.example.com')),
    ).toEqual([]);
  });

  it('should move a REST mapping to the root of the domain', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/rest/api.example.com');
    await user.click(await screen.findByRole('radio', { name: /shop/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit API mapping' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /^Stage/ }));
    await user.click(await dialog.findByRole('option', { name: 'prod' }));
    await user.clear(dialog.getByRole('textbox', { name: 'Path' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the API mapping (none).'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${DOMAIN_NAMES_API}/rest/api.example.com/mappings/shop`),
    ).toEqual([{ apiId: 'shopid01', stage: 'prod', path: '' }]);
  });

  it('should offer only HTTP APIs for an HTTP domain and refuse a bad path', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/http/web.example.com');
    await user.click(await screen.findByRole('button', { name: 'Add API mapping' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /^API/ }));
    expect(dialog.queryByRole('option', { name: /shop/ })).not.toBeInTheDocument();
    expect(dialog.queryByRole('option', { name: /chat/ })).not.toBeInTheDocument();
    await user.click(await dialog.findByRole('option', { name: /orders/ }));
    await user.click(dialog.getByRole('button', { name: /^Stage/ }));
    await user.click(await dialog.findByRole('option', { name: '$default' }));
    await user.type(dialog.getByRole('textbox', { name: 'Path' }), 'v1//orders');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add API mapping' }));
    expect(
      await dialog.findByText(/with \/ between segments/, { selector: '[id]' }),
    ).toBeInTheDocument();
    await user.clear(dialog.getByRole('textbox', { name: 'Path' }));
    await user.type(dialog.getByRole('textbox', { name: 'Path' }), 'v1/orders');
    await user.click(dialog.getByRole('button', { name: 'Add API mapping' }));

    // Assert
    expect(
      await screen.findByText('Successfully added the API mapping v1/orders.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${DOMAIN_NAMES_API}/http/web.example.com/mappings`),
    ).toEqual([{ apiId: 'ordersid01', stage: '$default', path: 'v1/orders' }]);
  });

  it('should show a refused truststore on its field until the URI changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDomainNamesApi({ [`POST ${DOMAIN_NAMES_API}`]: TRUSTSTORE_REFUSAL });
    renderApp('/apigateway/domain-names/create');
    await user.type(
      await screen.findByRole('textbox', { name: 'Domain name' }),
      'mtls.example.com',
    );
    await user.click(screen.getByRole('button', { name: /^ACM certificate/ }));
    await user.click(await screen.findByRole('option', { name: /\*\.example\.com/ }));
    await user.click(screen.getByRole('checkbox', { name: /Mutual TLS authentication/ }));
    await user.type(screen.getByRole('textbox', { name: 'Truststore URI' }), TRUSTSTORE_URI);
    await user.click(screen.getByRole('button', { name: /^Ownership verification certificate/ }));
    await user.click(await screen.findByRole('option', { name: /\*\.example\.com/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add domain name' }));

    // Assert
    const uriField = screen.getByRole('textbox', { name: 'Truststore URI' });
    expect(
      await screen.findByText('Certificate 1 of the truststore is not a valid PEM certificate.'),
    ).toBeInTheDocument();
    expect(uriField).toHaveAttribute('aria-invalid', 'true');
    await user.type(uriField, 'x');
    expect(
      screen.queryByText('Certificate 1 of the truststore is not a valid PEM certificate.'),
    ).not.toBeInTheDocument();
  });

  it('should show a refused truststore in the edit dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDomainNamesApi({
      [`PUT ${DOMAIN_NAMES_API}/http/mtls.example.com`]: TRUSTSTORE_REFUSAL,
    });
    renderApp('/apigateway/domain-names/http/mtls.example.com');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await dialog.findByText('Certificate 1 of the truststore is not a valid PEM certificate.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('should show the truststore of a mutual TLS domain name and turn mutual TLS off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/http/mtls.example.com');
    expect(await screen.findByText('Active')).toBeInTheDocument();
    expect(screen.getByText(TRUSTSTORE_URI)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Mutual TLS authentication/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated domain name mtls.example.com.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${DOMAIN_NAMES_API}/http/mtls.example.com`)).toEqual(
      [{ certificateArn: CERTIFICATE_ARN, securityPolicy: 'TLS_1_2', mutualTls: null }],
    );
  });

  it('should save the edited resource policy of a private domain name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/rest/in.example.com%2Babc123');
    await user.click(await screen.findByRole('tab', { name: 'Resource policy' }));
    expect(screen.queryByText('Mutual TLS authentication')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit resource policy' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit resource policy' }));
    fireEvent.change(dialog.getByLabelText('Resource policy'), { target: { value: '[]' } });
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(dialog.getByText('Enter the policy as a JSON object.')).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText('Resource policy'), {
      target: { value: '{"Version":"2012-10-17"}' },
    });
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the resource policy of in.example.com.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${PRIVATE_DOMAIN_API}/policy`)).toEqual([
      { policy: '{"Version":"2012-10-17"}' },
    ]);
  });

  it('should show a not-found state for a missing domain name', async () => {
    // Arrange
    mockApi({
      [`${DOMAIN_NAMES_API}/http/gone.example.com`]: {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'Invalid domain name identifier specified' } },
      },
    });

    // Act
    renderApp('/apigateway/domain-names/http/gone.example.com');

    // Assert
    expect(await screen.findByText('Domain name not found')).toBeInTheDocument();
  });
});
