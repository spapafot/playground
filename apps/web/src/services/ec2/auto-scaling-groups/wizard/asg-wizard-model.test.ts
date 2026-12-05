import { describe, expect, it } from 'vitest';

import { TARGET_GROUP_ARN } from '../asg-test-data';
import {
  changeTargetGroups,
  changeVpc,
  createInitialValues,
  toCreateInput,
  validateGroupSizeStep,
  validateWizardTags,
  type AsgWizardValues,
} from './asg-wizard-model';

function valuesWith(overrides: Partial<AsgWizardValues>): AsgWizardValues {
  return { ...createInitialValues(), ...overrides };
}

describe('asg-wizard-model', () => {
  describe('validateGroupSizeStep', () => {
    it('should report a max below the desired capacity', () => {
      // Arrange
      const values = valuesWith({ desiredCapacity: '3', maxSize: '2' });

      // Act
      const errors = validateGroupSizeStep(values);

      // Assert
      expect(errors.size).toEqual({
        maxSize: 'Max desired capacity must be equal or greater than desired capacity.',
      });
    });

    it('should refuse a request count policy whose target group is no longer attached', () => {
      // Arrange
      const values = valuesWith({
        scaling: 'target-tracking',
        loadBalancing: 'none',
        targetGroupArns: [TARGET_GROUP_ARN],
        policy: {
          ...createInitialValues().policy,
          metricType: 'ALBRequestCountPerTarget',
          targetGroupArn: TARGET_GROUP_ARN,
        },
      });

      // Act
      const errors = validateGroupSizeStep(values);

      // Assert
      expect(errors.policy.targetGroupArn).toBe('Choose a target group.');
    });
  });

  describe('changes that clear dependent values', () => {
    it('should clear the subnets and target groups when the VPC changes', () => {
      // Arrange
      const values = valuesWith({
        vpcId: 'vpc-1',
        subnetIds: ['subnet-1'],
        targetGroupArns: [TARGET_GROUP_ARN],
      });

      // Act
      const changes = changeVpc(values, 'vpc-2');

      // Assert
      expect(changes).toMatchObject({ vpcId: 'vpc-2', subnetIds: [], targetGroupArns: [] });
    });

    it('should drop the policy target group when it is removed from the group', () => {
      // Arrange
      const values = valuesWith({
        targetGroupArns: [TARGET_GROUP_ARN],
        policy: { ...createInitialValues().policy, targetGroupArn: TARGET_GROUP_ARN },
      });

      // Act
      const changes = changeTargetGroups(values, []);

      // Assert
      expect(changes.policy?.targetGroupArn).toBeNull();
    });
  });

  it('should flag repeated tag keys and long values', () => {
    // Act
    const errors = validateWizardTags([
      { key: 'team', value: 'a', propagateAtLaunch: true },
      { key: 'team', value: 'x'.repeat(257), propagateAtLaunch: false },
    ]);

    // Assert
    expect(errors).toEqual({
      keys: [null, 'Tag keys must be unique.'],
      values: [null, 'The value must be no more than 256 characters.'],
    });
  });

  it('should send the attached target groups only when attaching to a load balancer', () => {
    // Arrange
    const values = valuesWith({
      name: ' web ',
      launchTemplateId: 'lt-1',
      subnetIds: ['subnet-1'],
      loadBalancing: 'none',
      targetGroupArns: [TARGET_GROUP_ARN],
      elbHealthCheck: true,
    });

    // Act
    const input = toCreateInput(values);

    // Assert
    expect(input).toMatchObject({
      name: 'web',
      targetGroupArns: [],
      healthCheckType: 'ELB',
      healthCheckGracePeriod: 300,
      scalingPolicy: undefined,
    });
  });
});
