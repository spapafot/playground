import { describe, expect, it } from 'vitest';

import { describeCaller } from './caller-identity';

describe('describeCaller', () => {
  it.each([
    ['arn:aws:iam::000000000000:user/emulator', 'IAM user', 'emulator'],
    ['arn:aws:iam::000000000000:user/teams/dev/anna', 'IAM user', 'anna'],
    ['arn:aws:iam::000000000000:root', 'Signed in as', 'Root user'],
    ['arn:aws:sts::000000000000:assumed-role/Admin/anna', 'Assumed role', 'Admin/anna'],
    ['arn:aws:sts::000000000000:federated-user/anna', 'Federated user', 'anna'],
    ['arn:aws:other::000000000000:robot/r2', 'Identity', 'arn:aws:other::000000000000:robot/r2'],
  ])('should read %s', (arn, label, name) => {
    expect(describeCaller(arn)).toEqual({ label, name });
  });

  it('should know nothing while the ARN is missing', () => {
    expect(describeCaller(null)).toBeNull();
    expect(describeCaller(undefined)).toBeNull();
  });
});
