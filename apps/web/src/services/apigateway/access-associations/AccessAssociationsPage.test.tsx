import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { DomainNameSummary } from '../domain-names/domain-names-types';
import type { AccessAssociation } from './access-associations-types';

const ASSOCIATIONS_API = '/api/apigateway/domain-name-access-associations';
const DOMAIN_ARN = 'arn:aws:apigateway:us-east-1:000000000000:/domainnames/in.example.com+abc123';
const ASSOCIATION_ARN =
  'arn:aws:apigateway:us-east-1:000000000000:/domainnameaccessassociations/domainname/in.example.com+abc123/vpcesource/vpce-0a1b';

const association: AccessAssociation = {
  arn: ASSOCIATION_ARN,
  domainNameArn: DOMAIN_ARN,
  domainKey: 'in.example.com+abc123',
  sourceType: 'VPCE',
  source: 'vpce-0a1b',
};

const privateDomain: DomainNameSummary = {
  kind: 'rest',
  key: 'in.example.com+abc123',
  domainName: 'in.example.com',
  domainNameId: 'abc123',
  arn: DOMAIN_ARN,
  endpointType: 'PRIVATE',
  status: 'AVAILABLE',
  apiGatewayDomainName: null,
  hostedZoneId: null,
  securityPolicy: 'TLS_1_2',
  certificateArn: null,
  mutualTls: null,
  ownershipVerificationCertificateArn: null,
};

const publicDomain: DomainNameSummary = {
  ...privateDomain,
  key: 'api.example.com',
  domainName: 'api.example.com',
  domainNameId: null,
  arn: 'arn:aws:apigateway:us-east-1::/domainnames/api.example.com',
  endpointType: 'REGIONAL',
};

function mockAssociationsApi() {
  return mockApi({
    [ASSOCIATIONS_API]: { body: { accessAssociations: [association] } },
    [`POST ${ASSOCIATIONS_API}`]: { status: 201, body: { accessAssociation: association } },
    [`DELETE ${ASSOCIATIONS_API}?arn=${encodeURIComponent(ASSOCIATION_ARN)}`]: { status: 204 },
    [`${ASSOCIATIONS_API}/vpc-endpoints`]: {
      body: { vpcEndpoints: [{ id: 'vpce-0c2d', vpcId: 'vpc-1', state: 'available' }] },
    },
    '/api/apigateway/domain-names': { body: { domainNames: [privateDomain, publicDomain] } },
  });
}

describe('Domain name access associations page', () => {
  it('should list associations with a link to their private domain name', async () => {
    // Arrange
    mockAssociationsApi();

    // Act
    renderApp('/apigateway/domain-name-access-associations');

    // Assert
    expect(await screen.findByRole('link', { name: 'in.example.com' })).toHaveAttribute(
      'href',
      '/apigateway/domain-names/rest/in.example.com%2Babc123',
    );
    expect(screen.getByText('abc123')).toBeInTheDocument();
    expect(screen.getByText('VPC endpoint')).toBeInTheDocument();
  });

  it('should associate a VPC endpoint with a private domain name only', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAssociationsApi();
    renderApp('/apigateway/domain-name-access-associations');
    await user.click(await screen.findByRole('button', { name: 'Create association' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Create association' }));
    expect(dialog.getByText('Choose a private domain name.')).toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('button', { name: /^Private custom domain name/ }));
    expect(dialog.queryByRole('option', { name: /api\.example\.com/ })).not.toBeInTheDocument();
    await user.click(await dialog.findByRole('option', { name: /in\.example\.com/ }));
    await user.click(dialog.getByRole('button', { name: /^VPC endpoint/ }));
    await user.click(await dialog.findByRole('option', { name: /vpce-0c2d/ }));
    await user.click(dialog.getByRole('button', { name: 'Create association' }));

    // Assert
    expect(
      await screen.findByText('Successfully associated VPC endpoint vpce-0c2d.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ASSOCIATIONS_API)).toEqual([
      { domainNameArn: DOMAIN_ARN, vpcEndpointId: 'vpce-0c2d' },
    ]);
  });

  it('should delete an association by its ARN', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAssociationsApi();
    renderApp('/apigateway/domain-name-access-associations');
    await user.click(await screen.findByRole('radio', { name: /vpce-0a1b/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete domain name access association' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Access association vpce-0a1b was deleted.'),
    ).toBeInTheDocument();
  });
});
