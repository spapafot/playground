import { describe, expect, it } from 'vitest';

import { gigabitsOf, parameterError, toInstanceTypeSearch } from './finder-draft';

describe('parameterError', () => {
  it('should accept a range that is open on one side or on both', () => {
    expect(parameterError({ id: 'vcpus', min: '2', max: '' })).toBeUndefined();
    expect(parameterError({ id: 'memoryGiB', min: '', max: '0.5' })).toBeUndefined();
    expect(parameterError({ id: 'storageGb', min: ' ', max: '' })).toBeUndefined();
  });

  it('should refuse other numbers and a minimum above the maximum', () => {
    expect(parameterError({ id: 'vcpus', min: '1.5', max: '' })).toMatch(/whole numbers/);
    expect(parameterError({ id: 'networkGbps', min: '-1', max: '' })).toMatch(/0 or more/);
    expect(parameterError({ id: 'memoryGiB', min: '8', max: '4' })).toMatch(/above the maximum/);
  });

  it('should refuse a number that the emulator cannot read', () => {
    expect(parameterError({ id: 'vcpus', min: '99999999999', max: '' })).toBe(
      'Enter 2,147,483,647 or less.',
    );
    expect(parameterError({ id: 'memoryGiB', min: '', max: '9000000' })).toMatch(/2,097,151/);
  });
});

describe('toInstanceTypeSearch', () => {
  it('should send the limits that are set and leave out the empty parameters', () => {
    // Arrange
    const draft = {
      cpuManufacturer: 'amd',
      parameters: [
        { id: 'vcpus' as const, min: '2', max: '' },
        { id: 'storageGb' as const, min: '', max: '' },
      ],
    };

    // Act
    const search = toInstanceTypeSearch(draft, 'x86_64');

    // Assert
    expect(search).toEqual({ architecture: 'x86_64', cpuManufacturer: 'amd', vcpus: { min: 2 } });
  });
});

describe('gigabitsOf', () => {
  it('should read the speed from the text', () => {
    expect(gigabitsOf('Up to 12.5 Gigabit')).toBe(12.5);
    expect(gigabitsOf('4x 100 Gigabit')).toBe(400);
    expect(gigabitsOf('Low to Moderate')).toBe(0);
    expect(gigabitsOf(null)).toBe(0);
  });
});
