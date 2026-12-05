import { describe, expect, it } from 'vitest';
import { dialableHost, emulatorHostFrom, parseHostPort, toEndpointDto } from './endpoint.js';

describe('endpoint', () => {
  describe('dialableHost', () => {
    it.each(['0.0.0.0', '::', '[::]'])(
      'should replace the wildcard %s with the emulator host',
      (address) => {
        expect(dialableHost(address, '127.0.0.1')).toBe('127.0.0.1');
      },
    );

    it('should keep a real host name', () => {
      const address = 'lc-rds-ora.abc123.us-east-1.rds.amazonaws.com';

      expect(dialableHost(address, '127.0.0.1')).toBe(address);
    });
  });

  describe('toEndpointDto', () => {
    it('should keep the published port and rewrite the wildcard host', () => {
      expect(toEndpointDto('0.0.0.0', 9300, '127.0.0.1')).toEqual({
        address: '127.0.0.1',
        port: 9300,
      });
    });

    it('should return null when there is no address yet', () => {
      expect(toEndpointDto(undefined, 9300, '127.0.0.1')).toBeNull();
    });

    it('should return a null port when none is published', () => {
      expect(toEndpointDto('0.0.0.0', undefined, '127.0.0.1')).toEqual({
        address: '127.0.0.1',
        port: null,
      });
    });
  });

  describe('parseHostPort', () => {
    it('should split a proxy endpoint into host and port', () => {
      expect(parseHostPort('0.0.0.0:9318', '127.0.0.1')).toEqual({
        address: '127.0.0.1',
        port: 9318,
      });
    });

    it('should keep a host without a port', () => {
      expect(parseHostPort('proxy.example.com', '127.0.0.1')).toEqual({
        address: 'proxy.example.com',
        port: null,
      });
    });

    it('should return null for a missing endpoint', () => {
      expect(parseHostPort(undefined, '127.0.0.1')).toBeNull();
    });
  });

  describe('emulatorHostFrom', () => {
    it('should take the host name of the emulator endpoint', () => {
      expect(emulatorHostFrom('https://127.0.0.1:9297')).toBe('127.0.0.1');
    });
  });
});
