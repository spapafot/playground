import type { NetworkAcl, RouteTable } from '@aws-sdk/client-ec2';
import { describe, expect, it } from 'vitest';
import {
  mainRouteTable,
  networkAclForSubnet,
  routeTableForSubnet,
  routesToInternetGateway,
} from './vpc-lookups.js';

const MAIN_TABLE: RouteTable = {
  RouteTableId: 'rtb-main',
  VpcId: 'vpc-a',
  Associations: [{ Main: true, RouteTableAssociationId: 'rtbassoc-main' }],
  Routes: [{ DestinationCidrBlock: '10.0.0.0/16', GatewayId: 'local' }],
};
const CUSTOM_TABLE: RouteTable = {
  RouteTableId: 'rtb-custom',
  VpcId: 'vpc-a',
  Associations: [{ Main: false, SubnetId: 'subnet-public' }],
  Routes: [
    { DestinationCidrBlock: '10.0.0.0/16', GatewayId: 'local' },
    { DestinationCidrBlock: '0.0.0.0/0', GatewayId: 'igw-1' },
  ],
};
const OTHER_VPC_MAIN: RouteTable = {
  RouteTableId: 'rtb-other',
  VpcId: 'vpc-b',
  Associations: [{ Main: true }],
};
const TABLES = [OTHER_VPC_MAIN, MAIN_TABLE, CUSTOM_TABLE];

describe('vpc-lookups', () => {
  describe('mainRouteTable', () => {
    it('should return the main table of the given VPC only', () => {
      expect(mainRouteTable(TABLES, 'vpc-a')?.RouteTableId).toBe('rtb-main');
      expect(mainRouteTable(TABLES, 'vpc-c')).toBeUndefined();
    });
  });

  describe('routeTableForSubnet', () => {
    it('should return the explicitly associated table', () => {
      expect(routeTableForSubnet(TABLES, 'subnet-public', 'vpc-a')).toEqual({
        table: CUSTOM_TABLE,
        explicit: true,
      });
    });

    it('should fall back to the main table when the subnet has no association', () => {
      expect(routeTableForSubnet(TABLES, 'subnet-private', 'vpc-a')).toEqual({
        table: MAIN_TABLE,
        explicit: false,
      });
    });
  });

  describe('routesToInternetGateway', () => {
    it('should be true only for a table with a route to an igw- target', () => {
      expect(routesToInternetGateway(CUSTOM_TABLE)).toBe(true);
      expect(routesToInternetGateway(MAIN_TABLE)).toBe(false);
      expect(routesToInternetGateway(undefined)).toBe(false);
    });

    it('should not count a VPC endpoint route as internet access', () => {
      const table: RouteTable = {
        Routes: [{ DestinationPrefixListId: 'pl-1', GatewayId: 'vpce-1' }],
      };

      expect(routesToInternetGateway(table)).toBe(false);
    });
  });

  describe('networkAclForSubnet', () => {
    it('should find the ACL that lists the subnet', () => {
      const acls: NetworkAcl[] = [
        { NetworkAclId: 'acl-1', Associations: [{ SubnetId: 'subnet-a' }] },
        { NetworkAclId: 'acl-2', Associations: [{ SubnetId: 'subnet-b' }] },
      ];

      expect(networkAclForSubnet(acls, 'subnet-b')?.NetworkAclId).toBe('acl-2');
      expect(networkAclForSubnet(acls, 'subnet-c')).toBeUndefined();
    });
  });
});
