import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createApiSummary, createHttpStage, createRestStage } from '../apigateway-test-data';
import type { CertificateOption } from '../../../components/certificate-options';
import type { ApiMapping, DomainNameDetail, DomainNameSummary } from './domain-names-types';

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
    ).toEqual([
      {
        apiId: 'shopid01',
        stage: 'prod',
        path: '',
        loaded: { apiId: 'shopid01', stage: 'dev' },
      },
    ]);
  });

  it('should keep the chosen stage when the mapping got another API, and save it again', async () => {
    // Arrange
    const user = userEvent.setup();
    const detailPath = `${DOMAIN_NAMES_API}/rest/api.example.com`;
    const [mapping] = restDetail.mappings as [ApiMapping];
    const fetchMock = mockDomainNamesApi({
      ...changedElsewhere({
        read: detailPath,
        save: `PUT ${detailPath}/mappings/shop`,
        before: { domainName: { ...restDetail, mappings: [mapping] } },
        after: {
          domainName: {
            ...restDetail,
            mappings: [{ ...mapping, apiId: 'otherid01', apiName: 'other', stage: 'live' }],
          },
        },
        saved: { body: { mappings: [mapping] } },
      }),
    });
    renderApp('/apigateway/domain-names/rest/api.example.com');
    await user.click(await screen.findByRole('radio', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: 'Edit API mapping' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit API mapping' }));
    await user.click(dialog.getByRole('button', { name: /^Stage/ }));
    await user.click(await dialog.findByRole('option', { name: 'prod' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await dialog.findByText(/It is now stage live of other\./)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: /^Stage/ })).toHaveTextContent('prod');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated the API mapping shop.')).toBeVisible();
    const target = { apiId: 'shopid01', stage: 'prod' };
    expect(getRequestBodies(fetchMock, 'PUT', `${detailPath}/mappings/shop`)).toEqual([
      { ...target, loaded: { apiId: 'shopid01', stage: 'dev' } },
      { ...target, loaded: { apiId: 'otherid01', stage: 'live' } },
    ]);
  });

  it('should rename a mapping that has no stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const detailPath = `${DOMAIN_NAMES_API}/rest/api.example.com`;
    const [mapping] = restDetail.mappings as [ApiMapping];
    const fetchMock = mockDomainNamesApi({
      [detailPath]: {
        body: { domainName: { ...restDetail, mappings: [{ ...mapping, stage: '' }] } },
      },
    });
    renderApp('/apigateway/domain-names/rest/api.example.com');
    await user.click(await screen.findByRole('radio', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: 'Edit API mapping' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit API mapping' }));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Path' }), '-v2');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated the API mapping shop-v2.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${detailPath}/mappings/shop`)).toEqual([
      { path: 'shop-v2' },
    ]);
  });

  it('should send only the path of a mapping when its API and stage stay', async () => {
    // Arrange
    const user = userEvent.setup();
    const mappingPath = `${DOMAIN_NAMES_API}/rest/api.example.com/mappings/shop`;
    const fetchMock = mockDomainNamesApi({
      [`PUT ${mappingPath}`]: {
        status: 409,
        body: errorBody('ConflictException', 'Base path already exists for this domain name'),
      },
    });
    renderApp('/apigateway/domain-names/rest/api.example.com');
    await user.click(await screen.findByRole('radio', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: 'Edit API mapping' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit API mapping' }));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Path' }), '-v2');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Edit API mapping', {
      header: 'Failed to update the API mapping',
      message: 'Base path already exists for this domain name',
    });
    expect(getRequestBodies(fetchMock, 'PUT', mappingPath)).toEqual([{ path: 'shop-v2' }]);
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
    await user.type(dialog.getByRole('textbox', { name: /Truststore version/ }), 'v2');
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
      [{ mutualTls: null, loaded: { mutualTls: mutualTlsDetail.mutualTls } }],
    );
  });

  it('should keep the typed truststore version when the truststore changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const detailPath = `${DOMAIN_NAMES_API}/http/mtls.example.com`;
    const elsewhere = {
      truststoreUri: 's3://lc-apigw-truststores/new.pem',
      truststoreVersion: '7',
    };
    const fetchMock = mockDomainNamesApi({
      ...changedElsewhere({
        read: detailPath,
        save: `PUT ${detailPath}`,
        before: { domainName: mutualTlsDetail },
        after: { domainName: { ...mutualTlsDetail, mutualTls: elsewhere } },
        saved: { body: { domainName: mutualTlsDetail } },
      }),
    });
    renderApp('/apigateway/domain-names/http/mtls.example.com');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox', { name: /Truststore version/ }), 'v2');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await dialog.findByText(/new\.pem in version 7 now/)).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: /Truststore version/ })).toHaveValue('v2');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated domain name mtls.example.com.'),
    ).toBeInTheDocument();
    const typed = { truststoreUri: TRUSTSTORE_URI, truststoreVersion: 'v2' };
    expect(getRequestBodies(fetchMock, 'PUT', detailPath)).toEqual([
      { mutualTls: typed, loaded: { mutualTls: mutualTlsDetail.mutualTls } },
      { mutualTls: typed, loaded: { mutualTls: elsewhere } },
    ]);
  });

  it('should keep a newer security policy that the edit dialog does not offer', async () => {
    // Arrange
    const user = userEvent.setup();
    const newPolicyDetail = { ...restDetail, securityPolicy: 'SecurityPolicy_TLS13_1_3_2025_09' };
    const otherArn = 'arn:aws:acm:us-east-1:000000000000:certificate/5e6f7a8b';
    const updatePath = `${DOMAIN_NAMES_API}/rest/api.example.com`;
    const fetchMock = mockDomainNamesApi({
      [updatePath]: { body: { domainName: newPolicyDetail } },
      [`${DOMAIN_NAMES_API}/certificates`]: {
        body: {
          certificates: [
            ...certificates,
            { arn: otherArn, domainName: 'next.example.com', status: 'ISSUED' },
          ],
        },
      },
      [`PUT ${updatePath}`]: {
        status: 400,
        body: errorBody('BadRequestException', 'The certificate cannot be used.'),
      },
    });
    renderApp('/apigateway/domain-names/rest/api.example.com');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit domain name' }));

    // Act
    expect(
      dialog.getByRole('radio', { name: 'SecurityPolicy_TLS13_1_3_2025_09 (current)' }),
    ).toBeChecked();
    await user.click(dialog.getByRole('button', { name: /^ACM certificate/ }));
    await user.click(await screen.findByRole('option', { name: /next\.example\.com/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Edit domain name', {
      header: 'Failed to update domain name api.example.com',
      message: 'The certificate cannot be used.',
    });
    expect(getRequestBodies(fetchMock, 'PUT', updatePath)).toEqual([{ certificateArn: otherArn }]);
  });

  it('should close the edit dialog without a request when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDomainNamesApi();
    renderApp('/apigateway/domain-names/http/mtls.example.com');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit domain name' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit domain name' })).not.toBeInTheDocument(),
    );
    expect(getRequestBodies(fetchMock, 'PUT', `${DOMAIN_NAMES_API}/http/mtls.example.com`)).toEqual(
      [],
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
      { policy: '{"Version":"2012-10-17"}', loaded: PRIVATE_POLICY },
    ]);
  });

  it('should ask before it saves over a resource policy that changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const typed = '{"Version":"2012-10-17","Statement":[{"Effect":"Allow"}]}';
    const changed = '{"Version":"2012-10-17","Statement":[{"Effect":"Deny"}]}';
    const fetchMock = mockDomainNamesApi({
      ...changedElsewhere({
        read: PRIVATE_DOMAIN_API,
        save: `PUT ${PRIVATE_DOMAIN_API}/policy`,
        before: { domainName: privateDetail },
        after: { domainName: { ...privateDetail, policy: changed } },
        saved: { body: { domainName: { ...privateDetail, policy: typed } } },
      }),
    });
    renderApp('/apigateway/domain-names/rest/in.example.com%2Babc123');
    await user.click(await screen.findByRole('tab', { name: 'Resource policy' }));
    await user.click(screen.getByRole('button', { name: 'Edit resource policy' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit resource policy' }));
    fireEvent.change(dialog.getByLabelText('Resource policy'), { target: { value: typed } });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await dialog.findByText('The resource policy changed since you opened this page'),
    ).toBeInTheDocument();
    expect(dialog.getByLabelText('Resource policy')).toHaveValue(typed);
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('Successfully updated the resource policy of in.example.com.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${PRIVATE_DOMAIN_API}/policy`)).toEqual([
      { policy: typed, loaded: PRIVATE_POLICY },
      { policy: typed, loaded: changed },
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
