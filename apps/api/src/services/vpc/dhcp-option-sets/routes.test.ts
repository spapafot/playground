import {
  CreateDhcpOptionsCommand,
  DeleteDhcpOptionsCommand,
  DescribeDhcpOptionsCommand,
  type DhcpOptions,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createDhcpOptionSetsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const OPTIONS_ID = 'dopt-0abc';
const OPTION_SET: DhcpOptions = {
  DhcpOptionsId: OPTIONS_ID,
  OwnerId: '000000000000',
  DhcpConfigurations: [
    { Key: 'domain-name', Values: [{ Value: 'example.com' }] },
    { Key: 'domain-name-servers', Values: [{ Value: '10.0.0.2' }, { Value: 'AmazonProvidedDNS' }] },
    { Key: 'netbios-node-type', Values: [{ Value: '2' }] },
  ],
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createDhcpOptionSetsRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/dhcp-option-sets', () => {
  it('should show each option, empty when the set does not have it', async () => {
    // Arrange
    ec2Mock.on(DescribeDhcpOptionsCommand).resolves({ DhcpOptions: [OPTION_SET] });

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toEqual({
      dhcpOptionSets: [
        {
          dhcpOptionsId: OPTIONS_ID,
          name: null,
          ownerId: '000000000000',
          domainName: 'example.com',
          domainNameServers: ['10.0.0.2', 'AmazonProvidedDNS'],
          ntpServers: [],
          netbiosNameServers: [],
          netbiosNodeType: 2,
          ipv6PreferredLeaseTime: null,
          tags: [],
        },
      ],
    });
  });

  it('should send only the options with a value', async () => {
    // Arrange
    ec2Mock.on(CreateDhcpOptionsCommand).resolves({ DhcpOptions: OPTION_SET });

    // Act
    const response = await call('/', 'POST', {
      domainName: 'example.com',
      ntpServers: ['10.0.0.5', '2001:db8::1'],
      ipv6PreferredLeaseTime: 300,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(
      ec2Mock.commandCalls(CreateDhcpOptionsCommand)[0]?.args[0].input.DhcpConfigurations,
    ).toEqual([
      { Key: 'domain-name', Values: ['example.com'] },
      { Key: 'ntp-servers', Values: ['10.0.0.5', '2001:db8::1'] },
      { Key: 'ipv6-address-preferred-lease-time', Values: ['300'] },
    ]);
  });

  it.each([
    ['no option', {}],
    ['a domain name with a space', { domainName: 'a b' }],
    ['a name server that is no address', { domainNameServers: ['dns.example.com'] }],
    ['five name servers', { domainNameServers: Array<string>(5).fill('10.0.0.2') }],
    ['an unknown node type', { netbiosNodeType: 3 }],
    ['a short lease', { ipv6PreferredLeaseTime: 139 }],
  ])('should refuse %s', async (_case, body) => {
    // Act
    const response = await call('/', 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateDhcpOptionsCommand)).toHaveLength(0);
  });

  it('should answer 409 when a VPC uses the set', async () => {
    // Arrange
    ec2Mock.on(DescribeDhcpOptionsCommand).resolves({ DhcpOptions: [OPTION_SET] });
    ec2Mock.on(DeleteDhcpOptionsCommand).rejects(
      Object.assign(new Error('has dependencies and cannot be deleted'), {
        name: 'DependencyViolation',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await call(`/${OPTIONS_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
  });
});
