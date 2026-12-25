import { describe, expect, it } from 'vitest';

import {
  agentValuesFrom,
  hasAgentFormErrors,
  initialAgentValues,
  nameError,
  toUpdateInput,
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
      expect(hasAgentFormErrors(validateAgentForm(VALID_VALUES, null))).toBe(false);
    });

    it('should accept public ECR images and digests', () => {
      const errors = validateAgentForm(
        { ...VALID_VALUES, containerUri: 'public.ecr.aws/lc/agent@sha256:abc' },
        null,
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
        null,
      );

      // Assert
      expect(errors.variableKeys).toEqual([null, 'Enter a key.', 'Keys must be unique.']);
      expect(hasAgentFormErrors(errors)).toBe(true);
    });

    it('should not check the name and the untouched image of a stored agent', () => {
      // Arrange
      const opened = { ...VALID_VALUES, name: '', containerUri: '' };

      // Act
      const errors = validateAgentForm(opened, opened);

      // Assert
      expect(hasAgentFormErrors(errors)).toBe(false);
    });

    it('should ask for an image when a stored one was cleared', () => {
      const errors = validateAgentForm({ ...VALID_VALUES, containerUri: '' }, VALID_VALUES);
      expect(errors.containerUri).toBe('Enter a container image URI.');
    });
  });

  describe('toUpdateInput', () => {
    const opened = agentValuesFrom(
      createRuntime({ environmentVariables: { MODEL: 'haiku', STAGE: 'dev' } }),
    );

    it('should answer null when nothing was changed', () => {
      expect(toUpdateInput(opened, { ...opened }, ROLE_ARN)).toBeNull();
    });

    it('should hold only the changed fields', () => {
      // Act
      const input = toUpdateInput(
        opened,
        { ...opened, description: '', serverProtocol: 'A2A' },
        ROLE_ARN,
      );

      // Assert
      expect(input).toEqual({ description: '', serverProtocol: 'A2A' });
    });

    it('should name the variables that were set and removed, not the untouched ones', () => {
      // Act
      const input = toUpdateInput(
        opened,
        {
          ...opened,
          environmentVariables: [
            { key: 'MODEL', value: 'haiku' },
            { key: 'REGION', value: 'eu' },
          ],
        },
        ROLE_ARN,
      );

      // Assert
      expect(input).toEqual({
        environmentVariables: { set: { REGION: 'eu' }, remove: ['STAGE'] },
      });
    });

    it('should keep the network and the protocol of an agent that states no protocol', () => {
      // Arrange
      const stored = agentValuesFrom(createRuntime({ networkMode: 'VPC', serverProtocol: null }));

      // Act
      const input = toUpdateInput(stored, { ...stored, description: 'New' }, ROLE_ARN);

      // Assert
      expect(stored.networkMode).toBe('VPC');
      expect(input).toEqual({ description: 'New' });
    });
  });
});
