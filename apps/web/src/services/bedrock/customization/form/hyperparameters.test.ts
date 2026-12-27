import { describe, expect, it } from 'vitest';

import {
  defaultHyperparameters,
  hyperparameterConstraint,
  hyperparametersOf,
  isFixed,
  validateHyperparameter,
} from './hyperparameters';

const NOVA_LITE = 'amazon.nova-lite-v1:0';
const TITAN = 'amazon.titan-embed-image-v1:0';

function hyperparameter(modelId: string, name: string) {
  const found = hyperparametersOf(modelId).find((candidate) => candidate.name === name);
  if (!found) throw new Error(`${modelId} has no ${name}`);
  return found;
}

describe('hyperparameters', () => {
  it('should start with the defaults of the model', () => {
    expect(defaultHyperparameters(NOVA_LITE)).toEqual({
      epochCount: '2',
      batchSize: '1',
      learningRate: '0.00001',
      learningRateWarmupSteps: '10',
    });
    expect(defaultHyperparameters(TITAN)).toEqual({
      epochCount: '',
      batchSize: '576',
      learningRate: '0.00005',
    });
  });

  it('should know the Llama model with and without its context length', () => {
    const plain = hyperparametersOf('meta.llama3-1-8b-instruct-v1:0');

    expect(plain).toHaveLength(3);
    expect(hyperparametersOf('meta.llama3-1-8b-instruct-v1:0:128k')).toEqual(plain);
  });

  it('should have none for a model that it does not know', () => {
    expect(hyperparametersOf('cohere.command-text-v14')).toEqual([]);
    expect(defaultHyperparameters('amazon.nova-canvas-v1:0')).toEqual({});
  });

  it('should write the range without an exponent', () => {
    expect(hyperparameterConstraint(hyperparameter(NOVA_LITE, 'epochCount'))).toBe(
      'Enter an integer between 1 and 50.',
    );
    expect(hyperparameterConstraint(hyperparameter(NOVA_LITE, 'learningRate'))).toBe(
      'Enter a float value between 0.000001 and 0.0001',
    );
    expect(hyperparameterConstraint(hyperparameter(TITAN, 'learningRate'))).toBe(
      'Enter a float value between 0.00000005 and 1',
    );
  });

  it('should fix a value that has only one choice', () => {
    expect(isFixed(hyperparameter(NOVA_LITE, 'batchSize'))).toBe(true);
    expect(isFixed(hyperparameter(TITAN, 'batchSize'))).toBe(false);
  });

  it.each([
    ['epochCount', '1', true],
    ['epochCount', ' 50 ', true],
    ['epochCount', '51', false],
    ['epochCount', '1.5', false],
    ['epochCount', '', false],
    ['learningRate', '1e-5', true],
    ['learningRate', '0.000001', true],
    ['learningRate', '0.001', false],
    ['learningRate', '-0.00001', false],
    ['learningRate', 'fast', false],
    ['learningRateWarmupSteps', '0', true],
  ])('should check %s %j (valid: %s)', (name, value, isValid) => {
    const error = validateHyperparameter(hyperparameter(NOVA_LITE, name), value);

    expect(error === undefined).toBe(isValid);
  });
});
