import { describe, expect, it } from 'vitest';

import {
  defaultBlueprintId,
  defaultBundleId,
  initialCreateDatabaseForm,
  isPlanTooSmall,
  toCreateDatabaseInput,
  validateCreateDatabaseForm,
  type CreateDatabaseForm,
} from './create-database-form';
import {
  testDatabaseBlueprints,
  testDatabaseBundles,
  testDatabaseSnapshot,
} from './databases-test-data';

function validForm(changes: Partial<CreateDatabaseForm> = {}): CreateDatabaseForm {
  return {
    ...initialCreateDatabaseForm(),
    name: 'Database-1',
    blueprintId: 'mysql_8_4',
    bundleId: 'micro_2_0',
    ...changes,
  };
}

const NEW_DATABASE = { existingNames: [], isFromSnapshot: false };

describe('create-database-form', () => {
  describe('defaults', () => {
    it("should pick the engine's default version", () => {
      expect(defaultBlueprintId(testDatabaseBlueprints, 'postgres')).toBe('postgres_18');
      expect(defaultBlueprintId(testDatabaseBlueprints, 'mysql')).toBe('mysql_8_4');
    });

    it("should start on the cheapest Standard plan, or the snapshot's plan", () => {
      expect(defaultBundleId(testDatabaseBundles, null)).toBe('micro_2_0');
      expect(
        defaultBundleId(testDatabaseBundles, testDatabaseSnapshot({ fromBundleId: 'small_2_0' })),
      ).toBe('small_2_0');
    });

    it("should rule out plans smaller than the snapshot's disk", () => {
      const snapshot = testDatabaseSnapshot({ sizeInGb: 80 });
      const [small, micro] = testDatabaseBundles;
      if (!small || !micro) throw new Error('Missing test bundles');
      expect(isPlanTooSmall(micro, snapshot)).toBe(true);
      expect(isPlanTooSmall(small, snapshot)).toBe(false);
      expect(isPlanTooSmall(micro, null)).toBe(false);
    });
  });

  describe('validateCreateDatabaseForm', () => {
    it('should accept the defaults', () => {
      expect(validateCreateDatabaseForm(validForm(), NEW_DATABASE)).toBeNull();
    });

    it('should refuse a name another database has', () => {
      // Act
      const errors = validateCreateDatabaseForm(validForm(), {
        existingNames: ['database-1'],
        isFromSnapshot: false,
      });

      // Assert
      expect(errors?.name).toBe('A database named Database-1 already exists.');
    });

    it('should check the revealed credentials and the password confirmation', () => {
      // Act
      const errors = validateCreateDatabaseForm(
        validForm({
          isCredentialsShown: true,
          masterUsername: '1user',
          masterUserPassword: 'Secret-pass1',
          confirmPassword: 'Secret-pass2',
        }),
        NEW_DATABASE,
      );

      // Assert
      expect(errors?.masterUsername).toBeDefined();
      expect(errors?.confirmPassword).toBe("The passwords don't match.");
      expect(errors?.masterUserPassword).toBeUndefined();
    });

    it('should ignore the engine fields of a snapshot copy', () => {
      // Act
      const errors = validateCreateDatabaseForm(
        validForm({ blueprintId: null, isCredentialsShown: true, masterUsername: '' }),
        { existingNames: [], isFromSnapshot: true },
      );

      // Assert
      expect(errors).toBeNull();
    });
  });

  describe('toCreateDatabaseInput', () => {
    it('should send the default credentials and no password while they are hidden', () => {
      // Act
      const input = toCreateDatabaseInput(
        validForm({ masterUserPassword: 'typed-then-hidden', tags: [{ key: 'env', value: '' }] }),
        null,
      );

      // Assert
      expect(input).toEqual({
        name: 'Database-1',
        bundleId: 'micro_2_0',
        availabilityZone: 'us-east-1a',
        tags: [{ key: 'env' }],
        blueprintId: 'mysql_8_4',
        masterUsername: 'dbmasteruser',
        masterDatabaseName: 'dbmaster',
      });
    });

    it('should send only the snapshot, plan, zone, name and tags for a copy', () => {
      // Act
      const input = toCreateDatabaseInput(validForm({ bundleId: 'small_2_0' }), 'lc-ls-db-1-snap');

      // Assert
      expect(input).toEqual({
        name: 'Database-1',
        bundleId: 'small_2_0',
        availabilityZone: 'us-east-1a',
        tags: [],
        snapshotName: 'lc-ls-db-1-snap',
      });
    });
  });
});
