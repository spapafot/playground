import { describe, expect, it } from 'vitest';

import { hasErrors } from '../../components/form-errors';
import {
  type CommonJobValues,
  initialCommonJobValues,
  toCommonJobInput,
  validateCommonJobValues,
  validateCustomModelName,
  validateJobName,
} from './common-job-form';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

function complete(overrides: Partial<CommonJobValues> = {}): CommonJobValues {
  return {
    ...initialCommonJobValues('fine-tuning-job', 'fine-tuned-model'),
    outputDataS3Uri: 's3://lc-bucket/output/',
    ...overrides,
  };
}

describe('common-job-form', () => {
  it('should suggest names that Bedrock takes', () => {
    const { jobName, customModelName, serviceRole } = complete();

    expect(jobName).toMatch(/^fine-tuning-job-[0-9a-f]{8}$/);
    expect(customModelName).toMatch(/^fine-tuned-model-[0-9a-f]{8}$/);
    expect(serviceRole).toMatchObject({ mode: 'new' });
    expect(hasErrors(validateCommonJobValues(complete()))).toBe(false);
  });

  it.each([
    ['lc-job.v1+2', true],
    ['a', true],
    ['', false],
    ['-job', false],
    ['lc_job', false],
    ['j'.repeat(64), false],
  ])('should check the job name %j (valid: %s)', (jobName, isValid) => {
    expect(validateJobName(jobName) === undefined).toBe(isValid);
  });

  it.each([
    ['lc-model_1', true],
    ['model-', true],
    ['lc--model', false],
    ['lc.model', false],
    ['_model', false],
    ['m'.repeat(64), false],
  ])('should check the model name %j (valid: %s)', (name, isValid) => {
    expect(validateCustomModelName(name) === undefined).toBe(isValid);
  });

  it('should ask for subnets and security groups only with a VPC', () => {
    const vpc = { vpcId: 'vpc-1', subnetIds: [], securityGroupIds: [] };

    const errors = validateCommonJobValues(complete({ vpc }));

    expect(errors.subnetIds).toBe('Choose at least one subnet.');
    expect(errors.securityGroupIds).toBe('Choose at least one security group.');
    expect(validateCommonJobValues(complete())).not.toHaveProperty('subnetIds');
  });

  it('should refuse more security groups than Bedrock takes', () => {
    const securityGroupIds = Array.from({ length: 6 }, (_, index) => `sg-${index}`);
    const vpc = { vpcId: 'vpc-1', subnetIds: ['subnet-1'], securityGroupIds };

    const errors = validateCommonJobValues(complete({ vpc }));

    expect(errors.securityGroupIds).toBe('Choose up to 5 security groups.');
  });

  it('should send the key and the network only when they were chosen', () => {
    const plain = toCommonJobInput(
      complete({ modelKey: { usesCustomKey: false, kmsKeyArn: KEY_ARN } }),
      ROLE_ARN,
    );
    const custom = toCommonJobInput(
      complete({
        modelKey: { usesCustomKey: true, kmsKeyArn: ` ${KEY_ARN} ` },
        vpc: { vpcId: 'vpc-1', subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
      }),
      ROLE_ARN,
    );

    expect(plain).toMatchObject({ kmsKeyArn: undefined, vpc: undefined, roleArn: ROLE_ARN });
    expect(custom).toMatchObject({
      kmsKeyArn: KEY_ARN,
      vpc: { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
    });
  });
});
