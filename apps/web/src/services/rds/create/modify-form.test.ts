import { describe, expect, it } from 'vitest';

import { dbInstance } from './create-test-data';
import { type DatabaseForm, formFromInstance } from './database-form';
import { reapplyDatabaseForm, withPendingValues } from './modify-form';

const opened = formFromInstance(dbInstance());

function reapply(edits: Partial<DatabaseForm>, elsewhere: Partial<DatabaseForm>): DatabaseForm {
  return reapplyDatabaseForm(opened, { ...opened, ...edits }, { ...opened, ...elsewhere });
}

describe('reapplyDatabaseForm', () => {
  it('should keep the whole storage as the form shows it when one of its fields was edited', () => {
    const form = reapply({ allocatedStorage: '30' }, { storageType: 'io2', iops: '9000' });

    expect(form).toMatchObject({ allocatedStorage: '30', storageType: 'gp3', iops: '' });
  });

  it('should take over the storage that somebody else set when the user left it alone', () => {
    const form = reapply({ deletionProtection: true }, { allocatedStorage: '500' });

    expect(form).toMatchObject({ deletionProtection: true, allocatedStorage: '500' });
  });

  it('should keep a security group that somebody else added next to the one of the user', () => {
    const [group = ''] = opened.securityGroupIds;

    const form = reapply(
      { securityGroupIds: [group, 'sg-mine'] },
      { securityGroupIds: [group, 'sg-elsewhere'] },
    );

    expect(form.securityGroupIds).toEqual([group, 'sg-elsewhere', 'sg-mine']);
  });

  it('should keep the backups on for a new window when somebody turned them off', () => {
    const backupWindow = { ...opened.backupWindow, startHour: '03' };

    const form = reapply({ backupWindow }, { backupEnabled: false });

    expect(form).toMatchObject({ backupWindow, backupEnabled: true, backupRetention: 7 });
  });

  it('should drop the password once Secrets Manager manages it', () => {
    const form = reapply(
      { changePassword: true, password: 'longenough', confirmPassword: 'longenough' },
      { credentials: 'secrets-manager' },
    );

    expect(form).toMatchObject({
      credentials: 'secrets-manager',
      changePassword: false,
      password: '',
    });
  });
});

describe('withPendingValues', () => {
  it('should put the modifications that wait for the maintenance window over the values', () => {
    const instance = withPendingValues(
      dbInstance({
        pendingModifiedValues: { AllocatedStorage: 50, MultiAZ: true, MasterUserPassword: '****' },
      }),
    );

    expect(instance).toMatchObject({ allocatedStorage: 50, multiAZ: true, storageType: 'gp3' });
  });
});
