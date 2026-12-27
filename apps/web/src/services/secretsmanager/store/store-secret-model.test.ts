import { describe, expect, it } from 'vitest';

import {
  CUSTOMER_KEY_ARN,
  createDatabase,
  ROTATION_FUNCTION,
  secretArn,
} from '../secretsmanager-test-data';
import {
  buildCreateSecretInput,
  buildRotationInput,
  buildSecretString,
  createDefaultForm,
  findInvalidStep,
  formatReplicationLines,
  formatTagLines,
  NAME_CONSTRAINT,
  rdsSecretEngine,
  isStepValid,
  STEP_INDEX,
  type StoreSecretForm,
  validateConfigureStep,
  validateSecretName,
  validateSecretTags,
  validateSecretTypeStep,
} from './store-secret-model';

function createForm(overrides: Partial<StoreSecretForm> = {}): StoreSecretForm {
  return {
    ...createDefaultForm(),
    userName: 'admin',
    password: 'p@ss',
    name: 'app/db',
    ...overrides,
  };
}

describe('store-secret-model', () => {
  describe('buildSecretString', () => {
    it('should store the instance details when an RDS instance is chosen', () => {
      // Arrange
      const form = createForm({
        rdsInstance: createDatabase('lc-sm-db', { engine: 'aurora-postgresql', dbName: 'orders' }),
      });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(JSON.parse(secretString)).toEqual({
        username: 'admin',
        password: 'p@ss',
        engine: 'postgres',
        host: '127.0.0.1',
        port: 9304,
        dbname: 'orders',
        dbInstanceIdentifier: 'lc-sm-db',
      });
    });

    it('should leave dbname out when the RDS instance has no database name', () => {
      // Arrange
      const form = createForm({ rdsInstance: createDatabase('lc-sm-db', { engine: 'mysql' }) });

      // Act
      const value = JSON.parse(buildSecretString(form)) as Record<string, unknown>;

      // Assert
      expect(value).not.toHaveProperty('dbname');
      expect(value.engine).toBe('mysql');
    });

    it('should store only the user name and password when no RDS instance is chosen', () => {
      // Arrange
      const form = createForm();

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(secretString).toBe('{"username":"admin","password":"p@ss"}');
    });

    it('should store engine mongo with ssl when a DocumentDB cluster is chosen', () => {
      // Arrange
      const form = createForm({
        secretType: 'docdb',
        docdbCluster: createDatabase('lc-sm-docs', { engine: 'docdb', port: 27017 }),
      });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(JSON.parse(secretString)).toEqual({
        username: 'admin',
        password: 'p@ss',
        engine: 'mongo',
        host: '127.0.0.1',
        port: 27017,
        ssl: true,
        dbClusterIdentifier: 'lc-sm-docs',
      });
    });

    it('should store only the credentials for Redshift', () => {
      // Arrange
      const form = createForm({ secretType: 'redshift' });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(secretString).toBe('{"username":"admin","password":"p@ss"}');
    });

    it('should store the filled other database fields with the port as a number', () => {
      // Arrange
      const form = createForm({
        secretType: 'other-database',
        otherDatabase: { engine: 'sqlserver', host: ' db.local ', dbName: '', port: '1433' },
      });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(JSON.parse(secretString)).toEqual({
        username: 'admin',
        password: 'p@ss',
        engine: 'sqlserver',
        host: 'db.local',
        port: 1433,
      });
    });

    it('should store the key/value rows as a JSON object of strings', () => {
      // Arrange
      const form = createForm({
        secretType: 'other',
        value: {
          tab: 'key-value',
          rows: [
            { key: 'apiKey', value: 'abc' },
            { key: 'region', value: 'eu' },
          ],
          plaintext: '',
        },
      });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(secretString).toBe('{"apiKey":"abc","region":"eu"}');
    });

    it('should store the plaintext as typed', () => {
      // Arrange
      const form = createForm({
        secretType: 'other',
        value: { tab: 'plaintext', rows: [], plaintext: '  token-123\n' },
      });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(secretString).toBe('  token-123\n');
    });
  });

  describe('rdsSecretEngine', () => {
    it.each([
      ['postgres', 'postgres'],
      ['aurora-postgresql', 'postgres'],
      ['mysql', 'mysql'],
      ['aurora-mysql', 'mysql'],
      ['mariadb', 'mariadb'],
      ['oracle-ee', 'oracle'],
      ['sqlserver-ex', 'sqlserver'],
      ['db2-se', 'db2-se'],
    ])('should map engine %s to %s', (engine, expected) => {
      // Act
      const mapped = rdsSecretEngine(engine);

      // Assert
      expect(mapped).toBe(expected);
    });
  });

  describe('buildCreateSecretInput', () => {
    it('should omit the default key, an empty description, tags and replicas', () => {
      // Arrange
      const form = createForm({ name: ' app/db ', description: '   ' });

      // Act
      const input = buildCreateSecretInput(form);

      // Assert
      expect(input).toEqual({
        name: 'app/db',
        secretString: '{"username":"admin","password":"p@ss"}',
      });
    });

    it('should send the customer key, description, tags and replica Regions when set', () => {
      // Arrange
      const form = createForm({
        kmsKeyId: CUSTOMER_KEY_ARN,
        description: 'Orders database',
        tags: [{ key: 'team', value: 'payments' }],
        replicas: [
          { region: 'eu-west-1', kmsKeyId: null },
          { region: 'eu-central-1', kmsKeyId: CUSTOMER_KEY_ARN },
        ],
      });

      // Act
      const input = buildCreateSecretInput(form);

      // Assert
      expect(input).toEqual({
        name: 'app/db',
        description: 'Orders database',
        kmsKeyId: CUSTOMER_KEY_ARN,
        secretString: '{"username":"admin","password":"p@ss"}',
        tags: { team: 'payments' },
        replicaRegions: [
          { region: 'eu-west-1' },
          { region: 'eu-central-1', kmsKeyId: CUSTOMER_KEY_ARN },
        ],
      });
    });
  });

  describe('the alternating users strategy', () => {
    const rotation: StoreSecretForm['rotation'] = {
      ...createDefaultForm().rotation,
      enabled: true,
      lambdaArn: ROTATION_FUNCTION.functionArn,
      strategy: 'alternating',
      adminSecretArn: secretArn('admin'),
    };
    const mysql = { ...createDefaultForm().otherDatabase, engine: 'mysql' } as const;

    it('should store the secret that performs rotation in the value of a database', () => {
      // Arrange
      const form = createForm({ secretType: 'other-database', otherDatabase: mysql, rotation });

      // Act
      const secretString = buildSecretString(form);

      // Assert
      expect(JSON.parse(secretString)).toEqual({
        username: 'admin',
        password: 'p@ss',
        engine: 'mysql',
        masterarn: secretArn('admin'),
      });
    });

    it.each([
      ['rotation is off', { otherDatabase: mysql, rotation: { ...rotation, enabled: false } }],
      ['no engine is chosen any more', { rotation: { ...rotation, adminSecretArn: '' } }],
    ])('should store no such secret and ask for none when %s', (_case, overrides) => {
      // Arrange
      const form = createForm({ secretType: 'other-database', ...overrides });

      // Act and assert
      expect(JSON.parse(buildSecretString(form))).not.toHaveProperty('masterarn');
      expect(isStepValid(STEP_INDEX.rotation, form)).toBe(true);
    });
  });

  describe('buildRotationInput', () => {
    it('should return null when rotation is off', () => {
      // Act
      const input = buildRotationInput(createForm());

      // Assert
      expect(input).toBeNull();
    });

    it('should return the RotateSecret input when rotation is on', () => {
      // Arrange
      const form = createForm({
        rotation: {
          ...createDefaultForm().rotation,
          enabled: true,
          every: '12',
          lambdaArn: ROTATION_FUNCTION.functionArn,
        },
      });

      // Act
      const input = buildRotationInput(form);

      // Assert
      expect(input).toEqual({
        lambdaArn: ROTATION_FUNCTION.functionArn,
        rules: { scheduleExpression: 'rate(12 hours)' },
        rotateImmediately: true,
      });
    });
  });

  describe('validateSecretTypeStep', () => {
    it('should require a user name and password for database types', () => {
      // Arrange
      const form = createForm({ userName: ' ', password: '' });

      // Act
      const errors = validateSecretTypeStep(form);

      // Assert
      expect(errors).toEqual({ userName: 'Enter a user name.', password: 'Enter a password.' });
    });

    it.each(['0', '65536', '12.5', 'abc'])('should refuse the other database port %s', (port) => {
      // Arrange
      const form = createForm({
        secretType: 'other-database',
        otherDatabase: { engine: null, host: '', dbName: '', port },
      });

      // Act
      const errors = validateSecretTypeStep(form);

      // Assert
      expect(errors.port).toBe('Enter a port from 1 to 65535.');
    });

    it('should accept an other database without a port', () => {
      // Arrange
      const form = createForm({ secretType: 'other-database' });

      // Act
      const errors = validateSecretTypeStep(form);

      // Assert
      expect(errors).toEqual({});
    });

    it('should refuse an other type of secret with an empty key', () => {
      // Arrange
      const form = createForm({ secretType: 'other' });

      // Act
      const errors = validateSecretTypeStep(form);

      // Assert
      expect(errors.value).toBe('Fix the secret keys.');
    });
  });

  describe('validateSecretName', () => {
    it.each([
      ['', 'Enter a secret name.'],
      ['my secret', NAME_CONSTRAINT],
      ['rds!db-1', NAME_CONSTRAINT],
      ['a'.repeat(513), 'Secret name can have up to 512 characters.'],
    ])('should refuse the name "%s"', (name, expected) => {
      // Act
      const error = validateSecretName(name);

      // Assert
      expect(error).toBe(expected);
    });

    it('should accept alphanumerics and the characters /_+=.@-', () => {
      // Act
      const error = validateSecretName('prod/app_1+a=b.c@d-e');

      // Assert
      expect(error).toBeUndefined();
    });
  });

  describe('validateSecretTags', () => {
    it('should refuse tag keys that start with aws:', () => {
      // Arrange
      const tags = [
        { key: 'AWS:owner', value: 'x' },
        { key: 'team', value: 'payments' },
      ];

      // Act
      const errors = validateSecretTags(tags);

      // Assert
      expect(errors).toEqual(['Tag keys can\'t start with "aws:".', null]);
    });
  });

  describe('validateConfigureStep', () => {
    it('should refuse a description over 250 characters and a replica without a Region', () => {
      // Arrange
      const form = createForm({
        description: 'd'.repeat(251),
        replicas: [{ region: '', kmsKeyId: null }],
      });

      // Act
      const errors = validateConfigureStep(form);

      // Assert
      expect(errors.description).toBe('The description can have at most 250 characters.');
      expect(errors.replicas).toEqual(['Region needs to be selected']);
    });
  });

  describe('findInvalidStep', () => {
    it('should return the first step that cannot be left', () => {
      // Arrange
      const form = createForm({ name: '' });

      // Act
      const invalidStep = findInvalidStep(form);

      // Assert
      expect(invalidStep).toBe(STEP_INDEX.configure);
    });

    it('should return undefined when every step is valid', () => {
      // Act
      const invalidStep = findInvalidStep(createForm());

      // Assert
      expect(invalidStep).toBeUndefined();
    });
  });

  describe('review formatting', () => {
    it('should list tags as key = value lines', () => {
      // Act
      const lines = formatTagLines([{ key: ' team ', value: 'payments' }]);

      // Assert
      expect(lines).toEqual(['team = payments']);
    });

    it('should read Disabled without replicas and the Region names with them', () => {
      // Act
      const without = formatReplicationLines([{ region: '', kmsKeyId: null }]);
      const withRegions = formatReplicationLines([{ region: 'eu-west-1', kmsKeyId: null }]);

      // Assert
      expect(without).toEqual(['Disabled']);
      expect(withRegions).toEqual(['Europe (Ireland)']);
    });
  });
});
