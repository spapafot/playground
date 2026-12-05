import { describe, expect, it } from 'vitest';

import {
  formatEvaluationType,
  formatGmtDateTime,
  isEvaluationJobDeletable,
  metricOptionsFor,
  toModelId,
} from './build-assess-format';
import { formatSchema, validateSchema } from './data-automation/blueprint-form';
import { initialEvaluationValues, withTaskType } from './evaluations/evaluation-form';

describe('build-assess formatting', () => {
  it('should format a creation time in GMT', () => {
    // Act
    const text = formatGmtDateTime('2026-11-20T09:05:07.867Z');

    // Assert
    expect(text).toBe('November 20, 2026, 09:05:07 (GMT)');
  });

  it.each([
    [{ jobType: 'Automated', evaluatorModelIdentifiers: [] }, 'Automatic: Programmatic'],
    [{ jobType: 'Automated', evaluatorModelIdentifiers: ['m'] }, 'Automatic: LLM as a judge'],
    [{ jobType: 'Human', evaluatorModelIdentifiers: [] }, 'Human'],
    [{ jobType: null, evaluatorModelIdentifiers: [] }, '-'],
  ])('should name the evaluation type of %j "%s"', (job, expected) => {
    // Act
    const label = formatEvaluationType(job);

    // Assert
    expect(label).toBe(expected);
  });

  it('should let only finished jobs be deleted', () => {
    // Act
    const deletable = ['InProgress', 'Stopping', 'Completed', 'Failed', 'Stopped'].filter(
      isEvaluationJobDeletable,
    );

    // Assert
    expect(deletable).toEqual(['Completed', 'Failed', 'Stopped']);
  });

  it('should read the model id out of a foundation model ARN', () => {
    // Act
    const modelId = toModelId('arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0');

    // Assert
    expect(modelId).toBe('amazon.nova-pro-v1:0');
  });
});

describe('evaluation form', () => {
  it('should drop toxicity and pick the dataset of text classification', () => {
    // Arrange
    const values = initialEvaluationValues('role');

    // Act
    const next = withTaskType(values, 'Classification');

    // Assert
    expect(next.metricNames).toEqual(['Builtin.Accuracy', 'Builtin.Robustness']);
    expect(next.builtInDataset).toBe('Builtin.WomensEcommerceClothingReviews');
    expect(metricOptionsFor('Classification').map((option) => option.label)).toEqual([
      'Accuracy',
      'Robustness',
    ]);
  });
});

describe('blueprint schema', () => {
  it.each([
    ['', 'Enter the schema.'],
    ['{not json', 'The schema is not valid JSON.'],
    ['"text"', 'The schema must be a JSON object.'],
    ['{"class":"Invoice"}', null],
  ])('should check %j', (schema, expected) => {
    // Act
    const error = validateSchema(schema);

    // Assert
    expect(error).toBe(expected);
  });

  it('should indent a JSON schema and keep any other text as it is', () => {
    // Act
    const formatted = [formatSchema('{"class":"Invoice"}'), formatSchema('{not json')];

    // Assert
    expect(formatted).toEqual(['{\n  "class": "Invoice"\n}', '{not json']);
  });
});
