import { describe, expect, it } from 'vitest';

import { replacedValues } from '../../../../utils/edited-form';
import { CODE, createRuntime, IMAGE_URI, JWT } from '../runtime-test-data';
import type { AgentRuntime } from '../runtime-types';
import {
  agentChanges,
  type AgentFormValues,
  agentValuesFrom,
  describeAgent,
  hasAgentFormErrors,
  initialAgentValues,
  nameError,
  reapplyAgentEdits,
  toAgentSettings,
  toConfigurationInput,
  validateAgentChanges,
  validateAgentForm,
} from './agent-form';

const NEW_VALUES = initialAgentValues('AmazonBedrockAgentCoreRuntimeRole_ab12');
const VALID_VALUES: AgentFormValues = {
  ...NEW_VALUES,
  name: 'lc_agent',
  source: { ...NEW_VALUES.source, containerUri: IMAGE_URI },
};
const CODE_VALUES = {
  ...NEW_VALUES.source,
  type: 'CODE' as const,
  codeUri: 's3://lc-code/agents/agent.zip',
  entryPoint: 'main.py',
};

/** The service stores one that limits nothing, which the form refuses. */
const UNLIMITED_JWT = {
  ...JWT,
  allowedAudiences: [],
  allowedClients: [],
  allowedScopes: [],
  customClaims: [],
};

/** The request of the update form after `edit` changed what it was opened with. */
function updateInput(opened: AgentRuntime, edit: Partial<AgentFormValues>) {
  return updateInputFrom(opened, { ...agentValuesFrom(opened), ...edit });
}

function updateInputFrom(opened: AgentRuntime, values: AgentFormValues) {
  return toAgentSettings(opened, agentChanges(opened, values));
}

/** The form after a refused save, and what its alert names. */
function afterRefusal(opened: AgentRuntime, edited: AgentFormValues, stored: AgentRuntime) {
  const [first, reopened] = [agentValuesFrom(opened), agentValuesFrom(stored)];
  const values = reapplyAgentEdits(first, edited, reopened);
  const replaced = replacedValues(
    describeAgent(first),
    describeAgent(reopened),
    describeAgent(values),
  );
  return { values, replaced };
}

/** The errors of a form that was opened with the agent and nothing was changed elsewhere. */
function changeErrors(opened: AgentRuntime, values: AgentFormValues) {
  return validateAgentChanges(values, agentValuesFrom(opened), opened);
}

describe('agent-form', () => {
  describe('nameError', () => {
    it.each(['a', 'Agent_1', `a${'b'.repeat(47)}`])('should accept %s', (name) => {
      expect(nameError(name, 'Enter a name.')).toBeNull();
    });

    it.each(['1agent', 'lc-agent', '_agent', `a${'b'.repeat(48)}`])('should refuse %s', (name) => {
      expect(nameError(name, 'Enter a name.')).toMatch(/^Start with a letter/);
    });

    it('should ask for a name when it is empty', () => {
      expect(nameError('', 'Enter a name.')).toBe('Enter a name.');
    });
  });

  describe('validateAgentForm', () => {
    it('should accept a complete form', () => {
      expect(hasAgentFormErrors(validateAgentForm(VALID_VALUES))).toBe(false);
    });

    it('should accept public ECR images and digests', () => {
      const source = { ...VALID_VALUES.source, containerUri: 'public.ecr.aws/lc/agent@sha256:abc' };
      expect(validateAgentForm({ ...VALID_VALUES, source }).source.containerUri).toBeNull();
    });

    it('should report empty and repeated environment variable keys by row', () => {
      // Act
      const errors = validateAgentForm({
        ...VALID_VALUES,
        environmentVariables: [
          { key: 'MODEL', value: 'a' },
          { key: '', value: 'b' },
          { key: 'MODEL', value: 'c' },
        ],
      });

      // Assert
      expect(errors.variableKeys).toEqual([null, 'Enter a key.', 'Keys must be unique.']);
      expect(hasAgentFormErrors(errors)).toBe(true);
    });

    it.each(['', 's3://lc-code', 's3://lc-code/', 's3://lc-code/agents/', 'lc-code/agent.zip'])(
      'should refuse "%s" as the file of the code',
      (codeUri) => {
        const errors = validateAgentForm({ ...VALID_VALUES, source: { ...CODE_VALUES, codeUri } });
        expect(errors.source.codeUri).toMatch(/^Enter the S3 URI of a .zip file/);
      },
    );

    it('should ask for a VPC, then for what is missing in it', () => {
      // Arrange
      const network = { mode: 'VPC' as const, vpcId: '', subnetIds: [], securityGroupIds: [] };

      // Act
      const without = validateAgentForm({ ...VALID_VALUES, network });
      const empty = validateAgentForm({ ...VALID_VALUES, network: { ...network, vpcId: 'vpc-a' } });

      // Assert
      expect(without.network.vpcId).toBe('Choose a VPC.');
      expect(empty.network).toEqual({
        vpcId: null,
        subnetIds: 'Choose at least one subnet.',
        securityGroupIds: 'Choose at least one security group.',
      });
    });

    it.each(['', '59', '1.5', 'x'])('should refuse "%s" as a time', (idleSessionTimeout) => {
      const errors = validateAgentForm({ ...VALID_VALUES, idleSessionTimeout });
      expect(errors.idleSessionTimeout).toBe('Enter a whole number of 60 or more.');
    });

    it('should refuse an idle time that is longer than the maximum lifetime', () => {
      const times = { idleSessionTimeout: '301', maxLifetime: '300' };
      expect(validateAgentForm({ ...VALID_VALUES, ...times }).idleSessionTimeout).toBe(
        'Enter at most the maximum lifetime.',
      );
    });
  });

  describe('toConfigurationInput', () => {
    it('should send only the source, network and authorizer that are chosen', () => {
      // Act
      const input = toConfigurationInput({
        ...VALID_VALUES,
        source: { ...CODE_VALUES, containerUri: IMAGE_URI, codeVersionId: ' v1 ' },
        network: {
          mode: 'PUBLIC',
          vpcId: 'vpc-a',
          subnetIds: ['subnet-0a'],
          securityGroupIds: [],
        },
        authorizer: { ...VALID_VALUES.authorizer, discoveryUrl: JWT.discoveryUrl },
      });

      // Assert
      expect(input).toMatchObject({
        source: {
          type: 'CODE',
          bucket: 'lc-code',
          key: 'agents/agent.zip',
          versionId: 'v1',
          runtime: 'PYTHON_3_13',
          entryPoint: ['main.py'],
        },
        authorizer: { type: 'AWS_IAM' },
        idleSessionTimeoutSeconds: 900,
        maxLifetimeSeconds: 28800,
      });
      expect(input.network).toEqual({ mode: 'PUBLIC' });
    });
  });

  describe('when a stored agent is changed', () => {
    const vpc = { subnetIds: ['subnet-0a'], securityGroupIds: ['sg-0a'] };
    const opened = createRuntime({
      containerUri: null,
      code: { ...CODE, entryPoint: ['run agent', 'main.py'] },
      networkMode: 'VPC',
      vpc,
      jwt: JWT,
      environmentVariables: { MODEL: 'haiku', STAGE: 'dev' },
    });
    const values = agentValuesFrom(opened);

    it('should hold nothing when nothing was changed', () => {
      expect(agentChanges(opened, values)).toEqual({});
      expect(hasAgentFormErrors(changeErrors(opened, values))).toBe(false);
    });

    it('should not check stored values that the form itself would refuse', () => {
      // Arrange
      const odd = createRuntime({
        containerUri: null,
        code: null,
        serverProtocol: null,
        idleSessionTimeoutSeconds: null,
      });

      // Act
      const oddValues = agentValuesFrom(odd);

      // Assert
      expect(agentChanges(odd, oddValues)).toEqual({});
      expect(hasAgentFormErrors(changeErrors(odd, oddValues))).toBe(false);
    });

    it('should not check odd values that were stored elsewhere while the form was open', () => {
      const [first, stored] = [createRuntime(), createRuntime({ jwt: UNLIMITED_JWT })];
      const mine = { ...agentValuesFrom(stored), description: 'Mine' };
      const errors = validateAgentChanges(mine, agentValuesFrom(first), stored);
      expect(hasAgentFormErrors(errors)).toBe(false);
    });

    it('should ask for an image when a stored one was cleared', () => {
      // Arrange
      const image = createRuntime();
      const cleared = agentValuesFrom(image);

      // Act
      const errors = changeErrors(image, {
        ...cleared,
        source: { ...cleared.source, containerUri: '' },
      });

      // Assert
      expect(errors.source.containerUri).toBe('Enter a container image URI.');
    });

    it('should hold only the changed fields', () => {
      expect(updateInput(opened, { description: '', serverProtocol: 'A2A' })).toEqual({
        description: '',
        serverProtocol: 'A2A',
      });
    });

    it('should send the whole code with what was opened, and keep the parts of its entry point', () => {
      // Act
      const input = updateInput(opened, { source: { ...values.source, codeRuntime: 'NODE_22' } });

      // Assert
      expect(input).toEqual({
        source: {
          type: 'CODE',
          bucket: CODE.bucket,
          key: CODE.key,
          runtime: 'NODE_22',
          entryPoint: ['run agent', 'main.py'],
        },
        loaded: { source: { containerUri: null, code: opened.code } },
      });
    });

    it('should send what was opened with a new network and a new authorizer', () => {
      expect(
        updateInput(opened, {
          network: { ...values.network, mode: 'PUBLIC' },
          authorizer: { ...values.authorizer, type: 'AWS_IAM' },
        }),
      ).toEqual({
        network: { mode: 'PUBLIC' },
        authorizer: { type: 'AWS_IAM' },
        loaded: { network: { networkMode: 'VPC', vpc }, jwt: JWT },
      });
    });

    it('should name the variables that were set and removed, not the untouched ones', () => {
      expect(
        updateInput(opened, {
          environmentVariables: [
            { key: 'MODEL', value: 'haiku' },
            { key: 'REGION', value: 'eu' },
          ],
        }),
      ).toEqual({ environmentVariables: { set: { REGION: 'eu' }, remove: ['STAGE'] } });
    });

    it('should tell which session times the form was opened with, but not the variables', () => {
      const { idleSessionTimeoutSeconds, maxLifetimeSeconds } = opened;
      expect(
        updateInput(opened, {
          maxLifetime: '7200',
          environmentVariables: [
            { key: 'MODEL', value: 'sonnet' },
            { key: 'STAGE', value: opened.environmentVariables.STAGE ?? '' },
            { key: 'REGION', value: 'eu' },
          ],
        }),
      ).toEqual({
        maxLifetimeSeconds: 7200,
        environmentVariables: { set: { MODEL: 'sonnet', REGION: 'eu' }, remove: [] },
        loaded: { sessionTimes: { idleSessionTimeoutSeconds, maxLifetimeSeconds } },
      });
    });

    it('should put the changes on top of a version that was saved elsewhere', () => {
      // Arrange
      const edited: AgentFormValues = {
        ...values,
        description: 'Mine',
        environmentVariables: [
          { key: 'MODEL', value: 'sonnet' },
          { key: 'STAGE', value: 'dev' },
        ],
      };
      const stored = createRuntime({
        ...opened,
        version: '3',
        networkMode: 'PUBLIC',
        vpc: null,
        description: 'Theirs',
        environmentVariables: { ELSEWHERE: 'yes' },
      });

      // Act
      const { values: reapplied, replaced } = afterRefusal(opened, edited, stored);

      // Assert
      expect(updateInputFrom(stored, reapplied)).toEqual({
        description: 'Mine',
        environmentVariables: { set: { MODEL: 'sonnet' }, remove: [] },
      });
      expect(replaced).toEqual([
        { label: 'Description', text: 'Theirs' },
        { label: 'Environment variable MODEL', text: '' },
      ]);
    });

    it('should keep the whole source of the form and name the file that replaced it', () => {
      // Arrange
      const edited = { ...values, source: { ...values.source, codeRuntime: 'PYTHON_3_12' } };
      const code = { ...CODE, key: 'agents/agent-v2.zip', entryPoint: ['app.py'] };

      // Act
      const { values: reapplied, replaced } = afterRefusal(opened, edited, { ...opened, code });

      // Assert
      expect(replaced).toEqual([
        { label: 'S3 URI', text: 's3://lc-code/agents/agent-v2.zip' },
        { label: 'Entry point', text: 'app.py' },
      ]);
      const { source } = updateInputFrom({ ...opened, code }, reapplied);
      expect(source).toMatchObject({
        key: CODE.key,
        runtime: 'PYTHON_3_12',
        entryPoint: ['run agent', 'main.py'],
      });
    });

    it('should keep a required claim when the tokens were switched off elsewhere', () => {
      // Arrange
      const edited = {
        ...values,
        authorizer: { ...values.authorizer, allowedClients: 'app, other' },
      };
      const stored = { ...opened, jwt: null };

      // Act
      const { values: reapplied, replaced } = afterRefusal(opened, edited, stored);

      // Assert
      expect(updateInputFrom(stored, reapplied)).toEqual({
        authorizer: { type: 'CUSTOM_JWT', ...JWT, allowedClients: ['app', 'other'] },
        loaded: { jwt: null },
      });
      expect(replaced).toContainEqual({ label: 'Inbound Auth', text: 'IAM permissions' });
      expect(replaced).toContainEqual({ label: 'Required claims', text: '' });
    });

    it('should keep the name of a stored variable that has a space at its end', () => {
      // Arrange
      const spaced = createRuntime({ environmentVariables: { ' spaced ': 'x' } });
      const spacedValues = agentValuesFrom(spaced);
      const [variable] = spacedValues.environmentVariables;

      // Act
      const untouched = agentChanges(spaced, spacedValues);
      const edited = updateInput(spaced, {
        environmentVariables: [
          { key: variable?.key ?? '', value: 'y' },
          { key: ' NEW ', value: 'z' },
        ],
      });

      // Assert
      expect(untouched).toEqual({});
      expect(edited).toEqual({
        environmentVariables: { set: { ' spaced ': 'y', NEW: 'z' }, remove: [] },
      });
    });
  });
});
