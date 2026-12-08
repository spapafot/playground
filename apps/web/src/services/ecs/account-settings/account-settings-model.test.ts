import { describe, expect, it } from 'vitest';

import { callerName, changedSettings, toFormValues } from './account-settings-model';

describe('account settings model', () => {
  describe('callerName', () => {
    it('should show the user name of an IAM user ARN', () => {
      expect(callerName('arn:aws:iam::000000000000:user/emulator')).toBe('emulator');
    });

    it('should show the role and session of an assumed role, as the console does', () => {
      expect(callerName('arn:aws:sts::000000000000:assumed-role/Admin/dev')).toBe('Admin/dev');
    });

    it('should return null without an identity', () => {
      expect(callerName(null)).toBeNull();
    });
  });

  describe('toFormValues', () => {
    it('should read on and off as well as enabled and disabled', () => {
      // Arrange
      const view = {
        principalArn: null,
        settings: [
          { name: 'awsvpcTrunking', value: 'on', principalArn: null, type: null },
          { name: 'fargateEventWindows', value: 'off', principalArn: null, type: null },
          { name: 'containerInsights', value: 'enhanced', principalArn: null, type: null },
        ],
      };

      // Act
      const values = toFormValues(view);

      // Assert
      expect(values).toMatchObject({
        awsvpcTrunking: true,
        fargateEventWindows: false,
        containerInsights: 'enhanced',
        defaultLogDriverMode: 'non-blocking',
        fargateTaskRetirementWaitPeriod: '7',
      });
    });
  });

  describe('changedSettings', () => {
    it('should return one change per setting that differs, with the API values', () => {
      // Arrange
      const initial = toFormValues({ principalArn: null, settings: [] });

      // Act
      const changes = changedSettings(initial, {
        ...initial,
        tagResourceAuthorization: true,
        defaultLogDriverMode: 'blocking',
      });

      // Assert
      expect(changes).toEqual([
        { name: 'tagResourceAuthorization', value: 'enabled' },
        { name: 'defaultLogDriverMode', value: 'blocking' },
      ]);
    });
  });
});
