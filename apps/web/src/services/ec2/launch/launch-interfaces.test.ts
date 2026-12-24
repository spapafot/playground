import { describe, expect, it } from 'vitest';

import { createInstanceType } from '../instances/instances-test-data';
import {
  allowsOneInstanceOnly,
  changeInterface,
  fitInterfaces,
  interfacesFromTemplate,
  newInterface,
  removeInterface,
  toInterfaceInputs,
  validateInterfaces,
  type NetworkInterfaceDraft,
} from './launch-interfaces';

const SUBNET_ID = 'subnet-00000000000000007';
const GROUP_ID = 'sg-0000000000000000d';
const INTERFACE_ID = 'eni-0000000000000000a';
const NO_CONTEXT = { instanceType: undefined, cidrBlockOf: () => null };

function draft(changes: Partial<NetworkInterfaceDraft> = {}): NetworkInterfaceDraft {
  return { ...newInterface(null), ...changes };
}

describe('launch-interfaces', () => {
  describe('toInterfaceInputs', () => {
    it('should send nothing without interfaces and an empty primary one for untouched fields', () => {
      // Act
      const none = toInterfaceInputs([]);
      const untouched = toInterfaceInputs([draft()]);

      // Assert
      expect(none).toEqual({ primaryInterface: undefined, additionalInterfaces: undefined });
      expect(untouched).toEqual({ primaryInterface: {}, additionalInterfaces: undefined });
    });

    it('should send the chosen details and only the ID of an existing interface', () => {
      // Arrange
      const interfaces = [
        draft({
          description: 'web',
          privateIpAddress: '172.31.0.50',
          secondaryIpCount: '2',
          enaExpress: true,
          enaExpressUdp: false,
          enaQueueCount: '4',
          deleteOnTermination: true,
        }),
        draft({ subnetId: SUBNET_ID, securityGroupIds: [GROUP_ID], interfaceType: 'efa' }),
        draft({ networkInterfaceId: INTERFACE_ID, description: 'not sent' }),
      ];

      // Act
      const inputs = toInterfaceInputs(interfaces);

      // Assert
      expect(inputs).toEqual({
        primaryInterface: {
          description: 'web',
          privateIpAddress: '172.31.0.50',
          secondaryPrivateIpAddressCount: 2,
          enaExpress: true,
          enaExpressUdp: false,
          enaQueueCount: 4,
          deleteOnTermination: true,
        },
        additionalInterfaces: [
          { subnetId: SUBNET_ID, securityGroupIds: [GROUP_ID], interfaceType: 'efa' },
          { networkInterfaceId: INTERFACE_ID },
        ],
      });
    });

    it('should not send the UDP choice while ENA Express is off', () => {
      // Act
      const { primaryInterface } = toInterfaceInputs([
        draft({ enaExpress: false, enaExpressUdp: true }),
      ]);

      // Assert
      expect(primaryInterface).toEqual({ enaExpress: false });
    });
  });

  describe('interfacesFromTemplate', () => {
    it('should leave the subnet and groups of the primary interface to the form', () => {
      // Arrange
      const shared = {
        networkInterfaceId: null,
        associatePublicIpAddress: null,
        deleteOnTermination: true,
        interfaceType: null,
        privateIpAddress: null,
        secondaryPrivateIpAddressCount: null,
        enaExpress: null,
        enaExpressUdp: null,
        enaQueueCount: null,
        subnetId: SUBNET_ID,
        groupIds: [GROUP_ID],
      };

      // Act
      const interfaces = interfacesFromTemplate([
        { ...shared, deviceIndex: 1, description: 'second' },
        { ...shared, deviceIndex: 0, description: 'first' },
      ]);

      // Assert
      expect(interfaces).toMatchObject([
        { description: 'first', subnetId: null, securityGroupIds: [], deleteOnTermination: true },
        { description: 'second', subnetId: SUBNET_ID, securityGroupIds: [GROUP_ID] },
      ]);
    });
  });

  describe('an existing first interface', () => {
    const existing = draft({ networkInterfaceId: INTERFACE_ID });

    it('should give its subnet to the new interfaces that have none', () => {
      // Arrange
      const interfaces = [existing, draft(), draft({ subnetId: 'subnet-0a' })];

      // Act
      const { additionalInterfaces } = toInterfaceInputs(interfaces, SUBNET_ID);

      // Assert
      expect(additionalInterfaces).toEqual([{ subnetId: SUBNET_ID }, { subnetId: 'subnet-0a' }]);
    });

    it('should ask for a subnet while its own is not known', () => {
      // Arrange
      const interfaces = [existing, draft(), draft({ subnetId: SUBNET_ID })];

      // Act
      const errors = validateInterfaces(interfaces, {
        ...NO_CONTEXT,
        unknownInterfaceId: INTERFACE_ID,
      });

      // Assert
      expect(errors).toEqual([
        {},
        { subnetId: `The subnet of ${INTERFACE_ID} is not known. Choose a subnet.` },
        {},
      ]);
    });

    it('should clear the other subnets when another first interface is chosen', () => {
      // Arrange
      const second = draft({ subnetId: SUBNET_ID, description: 'web' });
      const other = { ...existing, networkInterfaceId: 'eni-0b' };

      // Act
      const moved = changeInterface([existing, second], other);
      const kept = changeInterface([existing, second], { ...second, description: 'api' });

      // Assert
      expect(moved).toEqual([other, { ...second, subnetId: null }]);
      expect(kept).toEqual([existing, { ...second, description: 'api' }]);
    });
  });

  describe('removeInterface', () => {
    it('should make the next interface the primary one, without its own subnet and groups', () => {
      // Arrange
      const first = draft();
      const second = draft({ subnetId: SUBNET_ID, securityGroupIds: [GROUP_ID] });

      // Act
      const interfaces = removeInterface([first, second], first.id);

      // Assert
      expect(interfaces).toEqual([{ ...second, subnetId: null, securityGroupIds: [] }]);
    });
  });

  describe('fitInterfaces', () => {
    it('should clear EFA and ENA Express for a type that supports neither', () => {
      // Arrange
      const interfaces = [
        draft({
          interfaceType: 'efa',
          enaExpress: true,
          enaQueueCount: '4',
          description: 'web',
        }),
      ];

      // Act
      const [fitted] = fitInterfaces(interfaces, createInstanceType('t3.micro'));

      // Assert
      expect(fitted).toMatchObject({
        interfaceType: null,
        enaExpress: null,
        enaQueueCount: null,
        description: 'web',
      });
    });
  });

  describe('allowsOneInstanceOnly', () => {
    it('should be true for a fixed address or an existing interface', () => {
      expect(allowsOneInstanceOnly([draft({ secondaryIpCount: '2' })])).toBe(false);
      expect(allowsOneInstanceOnly([draft({ privateIpAddress: '172.31.0.50' })])).toBe(true);
      expect(allowsOneInstanceOnly([draft({ networkInterfaceId: INTERFACE_ID })])).toBe(true);
    });
  });

  describe('validateInterfaces', () => {
    it('should check the addresses against the subnet and each other', () => {
      // Arrange
      const interfaces = [
        draft({ privateIpAddress: '172.31.0.50' }),
        draft({ privateIpAddress: '172.31.0.50' }),
        draft({ privateIpAddress: '10.0.0.1' }),
      ];

      // Act
      const errors = validateInterfaces(interfaces, {
        instanceType: undefined,
        cidrBlockOf: () => '172.31.0.0/20',
      });

      // Assert
      expect(errors).toEqual([
        {},
        { privateIpAddress: 'This address is already in the list.' },
        { privateIpAddress: "The address must be in the subnet's range, 172.31.0.0/20." },
      ]);
    });

    it('should limit the secondary addresses to what the instance type allows', () => {
      // Arrange
      const instanceType = createInstanceType('t3.micro');
      instanceType.details.ipv4AddressesPerInterface = 2;
      const context = { ...NO_CONTEXT, instanceType };

      // Act
      const allowed = validateInterfaces([draft({ secondaryIpCount: '1' })], context);
      const tooMany = validateInterfaces([draft({ secondaryIpCount: '2' })], context);

      // Assert
      expect(allowed).toBeUndefined();
      expect(tooMany).toEqual([{ secondaryIpCount: 'Enter 1, or leave the field empty.' }]);
    });

    it('should refuse an EFA-only primary interface', () => {
      // Act
      const errors = validateInterfaces([draft({ interfaceType: 'efa-only' })], NO_CONTEXT);

      // Assert
      expect(errors).toEqual([
        { interfaceType: 'The first network interface cannot be EFA-only.' },
      ]);
    });
  });
});
