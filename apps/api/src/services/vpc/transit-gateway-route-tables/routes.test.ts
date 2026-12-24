import {
  CreateTransitGatewayPrefixListReferenceCommand,
  CreateTransitGatewayRouteCommand,
  DeleteTransitGatewayRouteCommand,
  DescribeTransitGatewayRouteTablesCommand,
  DisassociateTransitGatewayRouteTableCommand,
  EC2Client,
  EnableTransitGatewayRouteTablePropagationCommand,
  GetTransitGatewayPrefixListReferencesCommand,
  GetTransitGatewayRouteTableAssociationsCommand,
  GetTransitGatewayRouteTablePropagationsCommand,
  ReplaceTransitGatewayRouteCommand,
  SearchTransitGatewayRoutesCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createTransitGatewayRouteTablesRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const TABLE_ID = 'tgw-rtb-0abc';
const ATTACHMENT_ID = 'tgw-attach-0abc';
const ATTACHMENT = {
  TransitGatewayAttachmentId: ATTACHMENT_ID,
  ResourceType: 'vpc' as const,
  ResourceId: 'vpc-0abc',
};
const ATTACHED_RESOURCE = {
  attachmentId: ATTACHMENT_ID,
  resourceType: 'vpc',
  resourceId: 'vpc-0abc',
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createTransitGatewayRouteTablesRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/transit-gateway-route-tables', () => {
  it('should collect everything the tabs of a route table show', async () => {
    // Arrange
    ec2Mock.on(DescribeTransitGatewayRouteTablesCommand).resolves({
      TransitGatewayRouteTables: [
        { TransitGatewayRouteTableId: TABLE_ID, DefaultAssociationRouteTable: true },
      ],
    });
    ec2Mock
      .on(GetTransitGatewayRouteTableAssociationsCommand)
      .resolves({ Associations: [{ ...ATTACHMENT, State: 'associated' }] });
    ec2Mock
      .on(GetTransitGatewayRouteTablePropagationsCommand)
      .resolves({ TransitGatewayRouteTablePropagations: [{ ...ATTACHMENT, State: 'enabled' }] });
    ec2Mock.on(GetTransitGatewayPrefixListReferencesCommand).resolves({
      TransitGatewayPrefixListReferences: [
        { PrefixListId: 'pl-0abc', State: 'available', Blackhole: true },
      ],
    });
    ec2Mock.on(SearchTransitGatewayRoutesCommand).resolves({
      Routes: [
        {
          DestinationCidrBlock: '10.0.0.0/16',
          Type: 'propagated',
          State: 'active',
          TransitGatewayAttachments: [ATTACHMENT],
        },
      ],
    });

    // Act
    const response = await call(`/${TABLE_ID}`);

    // Assert
    expect(response.body).toMatchObject({
      transitGatewayRouteTable: {
        routeTableId: TABLE_ID,
        isDefaultAssociation: true,
        isDefaultPropagation: false,
        associations: [{ ...ATTACHED_RESOURCE, state: 'associated' }],
        propagations: [{ ...ATTACHED_RESOURCE, state: 'enabled' }],
        prefixListReferences: [{ prefixListId: 'pl-0abc', state: 'available', attachment: null }],
        routes: [
          { destination: '10.0.0.0/16', type: 'propagated', attachments: [ATTACHED_RESOURCE] },
        ],
      },
    });
  });

  it('should answer 404 before it reads the entries of a missing table', async () => {
    // Arrange
    ec2Mock
      .on(DescribeTransitGatewayRouteTablesCommand)
      .resolves({ TransitGatewayRouteTables: [] });

    // Act
    const response = await call(`/${TABLE_ID}`);

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(SearchTransitGatewayRoutesCommand)).toHaveLength(0);
  });

  it('should name the attachment of an association and of a propagation in the path', async () => {
    // Arrange
    ec2Mock.on(EnableTransitGatewayRouteTablePropagationCommand).resolves({});
    ec2Mock.on(DisassociateTransitGatewayRouteTableCommand).resolves({});
    const expected = {
      TransitGatewayRouteTableId: TABLE_ID,
      TransitGatewayAttachmentId: ATTACHMENT_ID,
    };

    // Act
    const enabled = await call(`/${TABLE_ID}/propagations/${ATTACHMENT_ID}`, 'PUT');
    const removed = await call(`/${TABLE_ID}/associations/${ATTACHMENT_ID}`, 'DELETE');

    // Assert
    expect([enabled.status, removed.status]).toEqual([204, 204]);
    expect(
      ec2Mock.commandCalls(EnableTransitGatewayRouteTablePropagationCommand)[0]?.args[0].input,
    ).toEqual(expected);
    expect(
      ec2Mock.commandCalls(DisassociateTransitGatewayRouteTableCommand)[0]?.args[0].input,
    ).toEqual(expected);
  });

  it('should send a route to an attachment, then replace it with a blackhole', async () => {
    // Arrange
    ec2Mock.on(CreateTransitGatewayRouteCommand).resolves({});
    ec2Mock.on(ReplaceTransitGatewayRouteCommand).resolves({});
    const destination = '10.50.0.0/16';
    const expected = { TransitGatewayRouteTableId: TABLE_ID, DestinationCidrBlock: destination };

    // Act
    await call(`/${TABLE_ID}/routes`, 'POST', { destination, target: ATTACHMENT_ID });
    await call(`/${TABLE_ID}/routes`, 'PUT', { destination, target: null });

    // Assert
    expect(ec2Mock.commandCalls(CreateTransitGatewayRouteCommand)[0]?.args[0].input).toEqual({
      ...expected,
      TransitGatewayAttachmentId: ATTACHMENT_ID,
    });
    expect(ec2Mock.commandCalls(ReplaceTransitGatewayRouteCommand)[0]?.args[0].input).toEqual({
      ...expected,
      Blackhole: true,
    });
  });

  it('should delete the route of the query', async () => {
    // Arrange
    ec2Mock.on(DeleteTransitGatewayRouteCommand).resolves({});

    // Act
    const removed = await call(
      `/${TABLE_ID}/routes?destination=${encodeURIComponent('2001:db8::/32')}`,
      'DELETE',
    );
    const invalid = await call(`/${TABLE_ID}/routes?destination=everything`, 'DELETE');

    // Assert
    expect([removed.status, invalid.status]).toEqual([204, 400]);
    expect(ec2Mock.commandCalls(DeleteTransitGatewayRouteCommand)[0]?.args[0].input).toEqual({
      TransitGatewayRouteTableId: TABLE_ID,
      DestinationCidrBlock: '2001:db8::/32',
    });
  });

  it('should say in plain words that a route was deleted elsewhere', async () => {
    // Arrange
    ec2Mock
      .on(DeleteTransitGatewayRouteCommand)
      .rejects(
        Object.assign(
          new Error(
            `Route 10.90.5.0/24 does not exists in Transit Gateway Route Table ${TABLE_ID}.`,
          ),
          { name: 'InvalidRoute.NotFound', $metadata: { httpStatusCode: 400 } },
        ),
      );

    // Act
    const response = await call(`/${TABLE_ID}/routes?destination=10.90.5.0%2F24`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 404,
      body: {
        error: {
          message: `The transit gateway route table ${TABLE_ID} has no static route for 10.90.5.0/24.`,
        },
      },
    });
  });

  it('should reference a prefix list', async () => {
    // Arrange
    ec2Mock.on(CreateTransitGatewayPrefixListReferenceCommand).resolves({});

    // Act
    const response = await call(`/${TABLE_ID}/prefix-list-references/pl-0abc`, 'POST', {
      target: null,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(CreateTransitGatewayPrefixListReferenceCommand)[0]?.args[0].input,
    ).toEqual({ TransitGatewayRouteTableId: TABLE_ID, PrefixListId: 'pl-0abc', Blackhole: true });
  });
});
