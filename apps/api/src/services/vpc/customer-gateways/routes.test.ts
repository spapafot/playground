import {
  CreateCustomerGatewayCommand,
  type CustomerGateway,
  DeleteCustomerGatewayCommand,
  DescribeCustomerGatewaysCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createCustomerGatewaysRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const GATEWAY: CustomerGateway = {
  CustomerGatewayId: 'cgw-0abc',
  State: 'available',
  Type: 'ipsec.1',
  BgpAsn: '65010',
  IpAddress: '203.0.113.10',
  DeviceName: 'office-router',
  Tags: [{ Key: 'Name', Value: 'office' }],
};
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/abc';

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createCustomerGatewaysRoutes(createTestContext()), path, method, body);
}

function createdInput() {
  return ec2Mock.commandCalls(CreateCustomerGatewayCommand)[0]?.args[0].input;
}

beforeEach(() => {
  ec2Mock.reset();
  ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({ CustomerGateways: [] });
});

describe('/api/vpc/customer-gateways', () => {
  it('should list the gateways with an ASN of either size', async () => {
    // Arrange
    ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({
      CustomerGateways: [
        GATEWAY,
        { CustomerGatewayId: 'cgw-0d', State: 'deleted', BgpAsnExtended: '4200000000' },
      ],
    });

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toEqual({
      customerGateways: [
        {
          customerGatewayId: 'cgw-0abc',
          name: 'office',
          state: 'available',
          type: 'ipsec.1',
          bgpAsn: '65010',
          ipAddress: '203.0.113.10',
          certificateArn: null,
          deviceName: 'office-router',
          tags: [{ key: 'Name', value: 'office' }],
        },
        {
          customerGatewayId: 'cgw-0d',
          name: null,
          state: 'deleted',
          type: null,
          bgpAsn: '4200000000',
          ipAddress: null,
          certificateArn: null,
          deviceName: null,
          tags: [],
        },
      ],
    });
  });

  it('should create a gateway with its name and device', async () => {
    // Arrange
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({ CustomerGateway: GATEWAY });

    // Act
    const response = await call('/', 'POST', {
      name: 'office',
      bgpAsn: 65010,
      ipAddress: '203.0.113.10',
      deviceName: 'office-router',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(createdInput()).toMatchObject({
      Type: 'ipsec.1',
      BgpAsn: 65010,
      IpAddress: '203.0.113.10',
      DeviceName: 'office-router',
      TagSpecifications: [
        { ResourceType: 'customer-gateway', Tags: [{ Key: 'Name', Value: 'office' }] },
      ],
    });
  });

  it.each(['10.0.0.1', '1.0.0.1', '223.255.255.254', 'fd00::1'])(
    'should take the address %s',
    async (ipAddress) => {
      // Arrange
      ec2Mock.on(CreateCustomerGatewayCommand).resolves({ CustomerGateway: GATEWAY });

      // Act
      const response = await call('/', 'POST', { bgpAsn: 65010, ipAddress });

      // Assert
      expect(response.status).toBe(201);
    },
  );

  it('should store an IPv6 address in one spelling', async () => {
    // Arrange
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({ CustomerGateway: GATEWAY });

    // Act
    await call('/', 'POST', { bgpAsn: 65010, ipAddress: '2001:0DB8:0071:0:0:0:0:1' });

    // Assert
    expect(createdInput()).toMatchObject({ IpAddress: '2001:db8:71::1' });
  });

  it.each([
    ...['127.0.0.1', '169.254.10.1', '::1', '0:0:0:0:0:0:0:1', 'fe80::1', 'febf::1'],
    ...['0.0.0.0', '224.0.0.1', '239.255.255.255', '240.0.0.1', '255.255.255.255'],
    ...['::', '0:0:0:0:0:0:0:0', 'ff02::1'],
  ])('should refuse %s, which is the address of no device', async (ipAddress) => {
    // Act
    const response = await call('/', 'POST', { bgpAsn: 65010, ipAddress });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateCustomerGatewayCommand)).toHaveLength(0);
  });

  it('should send a 32-bit ASN in the extended field', async () => {
    // Arrange
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({ CustomerGateway: GATEWAY });

    // Act
    await call('/', 'POST', { bgpAsn: 4_200_000_000, certificateArn: CERTIFICATE_ARN });

    // Assert
    expect(createdInput()).toMatchObject({
      BgpAsn: undefined,
      BgpAsnExtended: 4_200_000_000,
      CertificateArn: CERTIFICATE_ARN,
    });
  });

  it('should answer 409 when EC2 returns a gateway that was there before', async () => {
    // Arrange
    ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({ CustomerGateways: [GATEWAY] });
    ec2Mock.on(CreateCustomerGatewayCommand).resolves({ CustomerGateway: GATEWAY });

    // Act
    const response = await call('/', 'POST', { bgpAsn: 65010, ipAddress: '203.0.113.10' });

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: { message: 'The customer gateway cgw-0abc has the same settings.' },
    });
  });

  it.each([
    ['no address and no certificate', { bgpAsn: 65000 }],
    ['an address that is none', { bgpAsn: 65000, ipAddress: 'office' }],
    ['an ASN out of range', { bgpAsn: 0, ipAddress: '203.0.113.10' }],
    ['a certificate that is no ARN', { bgpAsn: 65000, certificateArn: 'office' }],
  ])('should answer 400 for %s', async (_case, body) => {
    // Act
    const response = await call('/', 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateCustomerGatewayCommand)).toHaveLength(0);
  });

  it('should answer 404 for a gateway that does not exist', async () => {
    // Act
    const response = await call('/cgw-0abc');

    // Assert
    expect(response.status).toBe(404);
  });

  it('should delete a gateway', async () => {
    // Arrange
    ec2Mock.on(DeleteCustomerGatewayCommand).resolves({});

    // Act
    const response = await call('/cgw-0abc', 'DELETE');

    // Assert
    expect(response.status).toBe(204);
  });
});
