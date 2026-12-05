import { describe, expect, it } from 'vitest';

import {
  agentValuesFrom,
  hasAgentFormErrors,
  initialAgentValues,
  nameError,
  toConfigurationInput,
  validateAgentForm,
} from './agent-form';
import { createRuntime, IMAGE_URI, ROLE_ARN } from '../runtime-test-data';

const VALID_VALUES = {
  ...initialAgentValues('AmazonBedrockAgentCoreRuntimeRole_ab12'),
  name: 'lc_agent',
  containerUri: IMAGE_URI,
};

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
      expect(hasAgentFormErrors(validateAgentForm(VALID_VALUES, true))).toBe(false);
    });

    it('should accept public ECR images and digests', () => {
      const errors = validateAgentForm(
        { ...VALID_VALUES, containerUri: 'public.ecr.aws/lc/agent@sha256:abc' },
        true,
      );
      expect(errors.containerUri).toBeNull();
    });

    it('should report empty and repeated environment variable keys by row', () => {
      // Act
      const errors = validateAgentForm(
        {
          ...VALID_VALUES,
          environmentVariables: [
            { key: 'MODEL', value: 'a' },
            { key: '', value: 'b' },
            { key: 'MODEL', value: 'c' },
          ],
        },
        true,
      );

      // Assert
      expect(errors.variableKeys).toEqual([null, 'Enter a key.', 'Keys must be unique.']);
      expect(hasAgentFormErrors(errors)).toBe(true);
    });

    it('should not check the name on the update form', () => {
      expect(validateAgentForm({ ...VALID_VALUES, name: '' }, false).name).toBeNull();
    });
  });

  describe('agentValuesFrom', () => {
    it('should fill the update form from a version and send it back unchanged', () => {
      // Arrange
      const runtime = createRuntime();

      // Act
      const input = toConfigurationInput(agentValuesFrom(runtime), ROLE_ARN);

      // Assert
      expect(input).toEqual({
        description: 'Answers questions',
        containerUri: runtime.containerUri,
        roleArn: ROLE_ARN,
        networkMode: 'PUBLIC',
        serverProtocol: 'MCP',
        environmentVariables: { MODEL: 'haiku' },
      });
    });
  });
});
