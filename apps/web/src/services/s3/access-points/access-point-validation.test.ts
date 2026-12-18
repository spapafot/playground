import { describe, expect, it } from 'vitest';

import { vpcIdError } from './access-point-validation';

describe('vpcIdError', () => {
  it('should accept VPC IDs with 8 or 17 hexadecimal characters', () => {
    expect(vpcIdError('vpc-1a2b3c4d')).toBeUndefined();
    expect(vpcIdError('vpc-0123456789abcdef0')).toBeUndefined();
  });

  it('should refuse a VPC ID of another form', () => {
    for (const vpcId of ['vpc-123', 'vpc-0123456789ABCDEF0', 'vpc-xyz12345', '']) {
      expect(vpcIdError(vpcId)).toBe('Enter a VPC ID, for example vpc-1234567890abcdef0.');
    }
  });
});
