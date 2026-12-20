import {
  APIGatewayClient,
  CreateDomainNameAccessAssociationCommand,
  DeleteDomainNameAccessAssociationCommand,
  DeleteDomainNameCommand,
  GetDomainNameAccessAssociationsCommand,
} from '@aws-sdk/client-api-gateway';
import { DescribeVpcEndpointsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createAccessAssociationRoutes } from './access-associations-routes.js';
import { createAccessAssociationsService } from './access-associations-service.js';
import { createApiMappingsService } from './api-mappings-service.js';
import { createDomainNamesService } from './domain-names-service.js';

const restMock = mockClient(APIGatewayClient);
const ec2Mock = mockClient(EC2Client);
const context = createTestApigatewayContext();
const service = createAccessAssociationsService(context);
const routes = new Hono().route('/associations', createAccessAssociationRoutes(service));
const DOMAIN_ARN = 'arn:aws:apigateway:us-east-1:000000000000:/domainnames/in.example.com+abc123';
const ASSOCIATION_ARN =
  'arn:aws:apigateway:us-east-1:000000000000:/domainnameaccessassociations/domainname/in.example.com+abc123/vpcesource/vpce-0a1b';

beforeEach(() => {
  restMock.reset();
  ec2Mock.reset();
});

describe('domain name access associations', () => {
  it('should list the associations of this account with their domain key', async () => {
    // Arrange
    restMock.on(GetDomainNameAccessAssociationsCommand).resolves({
      items: [
        {
          domainNameAccessAssociationArn: ASSOCIATION_ARN,
          domainNameArn: DOMAIN_ARN,
          accessAssociationSourceType: 'VPCE',
          accessAssociationSource: 'vpce-0a1b',
        },
      ],
    });

    // Act
    const associations = await service.listAccessAssociations();

    // Assert
    expect(associations).toEqual([
      {
        arn: ASSOCIATION_ARN,
        domainNameArn: DOMAIN_ARN,
        domainKey: 'in.example.com+abc123',
        sourceType: 'VPCE',
        source: 'vpce-0a1b',
      },
    ]);
    expect(
      restMock.commandCalls(GetDomainNameAccessAssociationsCommand)[0]?.args[0].input,
    ).toMatchObject({ resourceOwner: 'SELF' });
  });

  it('should associate a VPC endpoint and refuse anything else', async () => {
    // Arrange
    restMock.on(CreateDomainNameAccessAssociationCommand).resolves({
      domainNameAccessAssociationArn: ASSOCIATION_ARN,
      domainNameArn: DOMAIN_ARN,
    });
    const send = (body: unknown) =>
      routes.request('/associations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

    // Act
    const refused = await send({ domainNameArn: DOMAIN_ARN, vpcEndpointId: 'vpc-0a1b' });
    const created = await send({ domainNameArn: DOMAIN_ARN, vpcEndpointId: 'vpce-0a1b' });

    // Assert
    expect(refused.status).toBe(400);
    expect(created.status).toBe(201);
    expect(
      restMock.commandCalls(CreateDomainNameAccessAssociationCommand)[0]?.args[0].input,
    ).toEqual({
      domainNameArn: DOMAIN_ARN,
      accessAssociationSourceType: 'VPCE',
      accessAssociationSource: 'vpce-0a1b',
    });
  });

  it('should delete an association named by its ARN in the query string', async () => {
    // Arrange
    restMock.on(DeleteDomainNameAccessAssociationCommand).resolves({});

    // Act
    const response = await routes.request(
      `/associations?arn=${encodeURIComponent(ASSOCIATION_ARN)}`,
      { method: 'DELETE' },
    );

    // Assert
    expect(response.status).toBe(204);
    expect(
      restMock.commandCalls(DeleteDomainNameAccessAssociationCommand)[0]?.args[0].input,
    ).toEqual({ domainNameAccessAssociationArn: ASSOCIATION_ARN });
  });

  it('should offer only execute-api endpoints of the region', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [{ VpcEndpointId: 'vpce-0a1b', VpcId: 'vpc-1', State: 'Available' }],
    });

    // Act
    const response = await routes.request('/associations/vpc-endpoints');

    // Assert
    expect(await response.json()).toEqual({
      vpcEndpoints: [{ id: 'vpce-0a1b', vpcId: 'vpc-1', state: 'Available' }],
    });
    expect(ec2Mock.commandCalls(DescribeVpcEndpointsCommand)[0]?.args[0].input.Filters).toEqual([
      { Name: 'service-name', Values: ['com.amazonaws.us-east-1.execute-api'] },
    ]);
  });

  it('should delete the associations of a private domain name before the domain name', async () => {
    // Arrange
    restMock.on(GetDomainNameAccessAssociationsCommand).resolves({
      items: [
        { domainNameAccessAssociationArn: ASSOCIATION_ARN, domainNameArn: DOMAIN_ARN },
        {
          domainNameAccessAssociationArn: `${ASSOCIATION_ARN}-other`,
          domainNameArn: `${DOMAIN_ARN}x`,
        },
      ],
    });
    restMock.on(DeleteDomainNameAccessAssociationCommand).resolves({});
    restMock.on(DeleteDomainNameCommand).resolves({});
    const domainNames = createDomainNamesService(
      context,
      createApiMappingsService(context),
      service,
    );

    // Act
    await domainNames.deleteDomainName('rest', 'in.example.com+abc123');

    // Assert
    expect(
      restMock
        .commandCalls(DeleteDomainNameAccessAssociationCommand)
        .map((call) => call.args[0].input.domainNameAccessAssociationArn),
    ).toEqual([ASSOCIATION_ARN]);
    expect(restMock.commandCalls(DeleteDomainNameCommand)[0]?.args[0].input).toEqual({
      domainName: 'in.example.com',
      domainNameId: 'abc123',
    });
  });
});
