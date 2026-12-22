import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { takeCloudscapeWarnings } from './cloudscape-warnings';

const MAX_COLUMNS = 4;

describe('Cloudscape warnings', () => {
  it('should collect a warning about a wrong prop', () => {
    // Act
    render(<KeyValuePairs columns={MAX_COLUMNS + 1} items={[]} />);

    // Assert
    expect(takeCloudscapeWarnings()).toEqual([
      expect.stringContaining('[Key-value pairs] `columns` (5) must be <= 4'),
    ]);
  });

  it('should collect nothing when the props are right', () => {
    // Act
    render(<KeyValuePairs columns={MAX_COLUMNS} items={[]} />);

    // Assert
    expect(takeCloudscapeWarnings()).toEqual([]);
  });
});
