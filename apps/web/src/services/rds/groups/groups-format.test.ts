import { describe, expect, it } from 'vitest';

import type { EngineVersion } from '../rds-types';
import {
  applyMethodFor,
  familiesOf,
  groupIdentifierError,
  majorVersionsOf,
  parameterValueError,
  subnetGroupNameError,
} from './groups-format';
import type { Parameter } from './groups-types';

function parameter(overrides: Partial<Parameter>): Parameter {
  return {
    name: 'work_mem',
    value: '4096',
    description: null,
    source: 'engine-default',
    applyType: 'dynamic',
    dataType: 'integer',
    allowedValues: '64-2147483647',
    isModifiable: true,
    applyMethod: 'pending-reboot',
    minimumEngineVersion: null,
    ...overrides,
  };
}

function version(engine: string, family: string, majorVersion: string): EngineVersion {
  return {
    engine,
    version: `${majorVersion}.1`,
    majorVersion,
    description: null,
    parameterGroupFamily: family,
    isDefault: false,
    supportsReadReplica: true,
    exportableLogTypes: [],
    supportedCaCertificates: [],
    supportedEngineModes: [],
  };
}

describe('groups-format', () => {
  describe('parameterValueError', () => {
    it('should accept a value inside a numeric range and refuse one outside it', () => {
      expect(parameterValueError(parameter({}), '8192')).toBeNull();
      expect(parameterValueError(parameter({}), '10')).toBe('Enter a value from 64 to 2147483647.');
      expect(parameterValueError(parameter({}), 'lots')).toBe(
        'Enter a value from 64 to 2147483647.',
      );
    });

    it('should accept only a listed value when the allowed values are a list', () => {
      const binlogFormat = parameter({ dataType: 'string', allowedValues: 'ROW,STATEMENT,MIXED' });

      expect(parameterValueError(binlogFormat, 'ROW')).toBeNull();
      expect(parameterValueError(binlogFormat, 'row')).toBe('Enter one of: ROW, STATEMENT, MIXED.');
    });

    it('should accept a negative range start', () => {
      const timeout = parameter({ allowedValues: '-1-2147483647' });

      expect(parameterValueError(timeout, '-1')).toBeNull();
      expect(parameterValueError(timeout, '-2')).toBe('Enter a value from -1 to 2147483647.');
    });

    it('should leave allowed values it cannot read to the emulator', () => {
      expect(parameterValueError(parameter({ allowedValues: null }), 'anything')).toBeNull();
      expect(parameterValueError(parameter({ allowedValues: '.*' }), 'anything')).toBeNull();
    });

    it('should refuse an empty value', () => {
      expect(parameterValueError(parameter({}), ' ')).toBe('Enter a value.');
    });
  });

  it('should apply static parameters after a reboot and dynamic ones immediately', () => {
    expect(applyMethodFor(parameter({ applyType: 'static' }))).toBe('pending-reboot');
    expect(applyMethodFor(parameter({ applyType: 'dynamic' }))).toBe('immediate');
  });

  it('should list the families and the newest major versions of one engine', () => {
    const versions = [
      version('mysql', 'mysql5.7', '5.7'),
      version('mysql', 'mysql8.0', '8.0'),
      version('mysql', 'mysql8.0', '8.0'),
      version('mysql', 'mysql8.4', '8.4'),
      version('postgres', 'postgres16', '16'),
    ];

    expect(familiesOf(versions, 'mysql')).toEqual(['mysql5.7', 'mysql8.0', 'mysql8.4']);
    expect(majorVersionsOf(versions, 'mysql')).toEqual(['8.4', '8.0', '5.7']);
  });

  it('should check subnet group names and group identifiers as the console words them', () => {
    expect(subnetGroupNameError('my group_1.a')).toBeNull();
    expect(subnetGroupNameError('my/group')).not.toBeNull();
    expect(groupIdentifierError('my-group-1')).toBeNull();
    expect(groupIdentifierError('1group')).not.toBeNull();
    expect(groupIdentifierError('my--group')).not.toBeNull();
    expect(groupIdentifierError('my-group-')).not.toBeNull();
  });
});
