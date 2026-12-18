import { describe, expect, it } from 'vitest';

import { toColumnsInput, validateColumns } from './TableColumnsEditor';

function typeErrors(types: string[]): Array<string | undefined> {
  const columns = types.map((type, index) => ({ name: `c${index}`, type, isRequired: false }));
  return validateColumns(columns).map((errors) => errors.type);
}

describe('validateColumns', () => {
  it('should accept the Iceberg types S3 Tables takes', () => {
    // Arrange
    const types = [
      'string',
      'timestamptz_ns',
      'decimal(38,10)',
      'fixed[16]',
      'list<string>',
      ' int',
    ];

    // Act
    const errors = typeErrors(types);

    // Assert
    expect(errors).toEqual(types.map(() => undefined));
  });

  it('should name a type that Iceberg lacks under its column', () => {
    // Arrange
    const types = ['varchar', 'INT', 'decimal(39,1)', 'decimal(5,6)', ''];

    // Act
    const errors = typeErrors(types);

    // Assert
    const notIceberg = (type: string) =>
      `"${type}" isn't an Iceberg type. ` +
      'Choose one from the list, such as string, int or timestamp.';
    expect(errors).toEqual([
      notIceberg('varchar'),
      notIceberg('INT'),
      'A decimal takes a precision from 1 to 38 and a scale up to the precision.',
      'A decimal takes a precision from 1 to 38 and a scale up to the precision.',
      'Enter a type.',
    ]);
  });
});

describe('toColumnsInput', () => {
  it('should send the type without the spaces around it', () => {
    // Act
    const columns = toColumnsInput([{ name: 'id', type: ' long ', isRequired: true }]);

    // Assert
    expect(columns).toEqual([{ name: 'id', type: 'long', isRequired: true }]);
  });
});
