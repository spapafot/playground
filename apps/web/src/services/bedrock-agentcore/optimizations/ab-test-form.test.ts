import { describe, expect, it } from 'vitest';

import {
  abTestChanges,
  abTestFormValues,
  describeAbTest,
  hasAbTestErrors,
  newAbTestValues,
  validateAbTestChanges,
  validateAbTestForm,
  withCandidateType,
  withGateway,
  withSharedEvaluation,
} from './ab-test-form';
import {
  BUNDLE_ARN,
  BUNDLE_ID,
  createAbTest,
  EVALUATION_ARN,
  EVALUATION_ID,
  OTHER_EVALUATION_ARN,
  ROLE_ARN,
  VERSION_ID,
} from './optimizations-test-data';

const stored = createAbTest();
const values = abTestFormValues(stored);
const bundle = { type: 'BUNDLE', bundleArn: BUNDLE_ARN, versionId: VERSION_ID } as const;
const both = { ...bundle, type: 'TARGET_AND_BUNDLE', targetName: 'stable' } as const;

describe('validateAbTestForm', () => {
  it('should ask for every missing value', () => {
    expect(validateAbTestForm(newAbTestValues('lc-role'))).toMatchObject({
      name: 'Enter a name.',
      gatewayId: 'Choose a gateway.',
      control: 'Choose a target.',
      treatment: 'Choose a target.',
      evaluation: 'Please select an evaluation configuration.',
    });
  });

  it.each(['0', '100', '12.5', '', 'half'])('should refuse %j as the traffic', (text) => {
    const errors = validateAbTestForm({ ...values, treatmentPercentage: text });
    expect(errors.treatmentPercentage).toBe('Enter a whole number from 1 to 99.');
  });

  it('should ask for the version of a configuration bundle', () => {
    const errors = validateAbTestForm({ ...values, treatment: { ...bundle, versionId: '' } });
    expect(errors.treatment).toBe('Choose a version.');
  });

  it.each([
    ['Choose a target.', { ...both, targetName: '' }],
    ['Choose a configuration bundle.', { ...both, bundleArn: '', versionId: '' }],
    ['Choose a version.', { ...both, versionId: '' }],
    [undefined, both],
  ])('should answer %j for a variant with a target and a bundle', (message, control) => {
    expect(validateAbTestForm({ ...values, control }).control).toBe(message);
  });

  it('should ask for the second of two evaluation configurations', () => {
    const evaluation = withSharedEvaluation(values.evaluation, false);
    expect(evaluation.controlArn).toBe(EVALUATION_ARN);
    expect(hasAbTestErrors(validateAbTestForm({ ...values, evaluation }))).toBe(true);
    const complete = { ...evaluation, treatmentArn: OTHER_EVALUATION_ARN };
    expect(hasAbTestErrors(validateAbTestForm({ ...values, evaluation: complete }))).toBe(false);
  });
});

describe('withCandidateType', () => {
  it('should start another type empty and bring the stored one back', () => {
    expect(withCandidateType('BUNDLE', both)).toEqual({
      type: 'BUNDLE',
      bundleArn: '',
      versionId: '',
    });
    expect(withCandidateType('TARGET_AND_BUNDLE', both)).toEqual(both);
    expect(withCandidateType('TARGET')).toEqual({ type: 'TARGET', targetName: '' });
  });
});

describe('withGateway', () => {
  it('should forget the targets of the gateway before, but not a configuration bundle', () => {
    expect(withGateway({ ...values, treatment: bundle }, 'lc-other-abcdefghij')).toEqual({
      gatewayId: 'lc-other-abcdefghij',
      control: { type: 'TARGET', targetName: '' },
      treatment: bundle,
    });
  });
});

describe('abTestChanges', () => {
  it('should answer null when nothing was changed', () => {
    expect(abTestChanges(stored, values)).toBeNull();
    // Off and on again is no change
    const evaluation = withSharedEvaluation(withSharedEvaluation(values.evaluation, false), true);
    expect(abTestChanges(stored, { ...values, evaluation })).toBeNull();
  });

  it('should send the variants as a whole with those of the opened page', () => {
    expect(abTestChanges(stored, { ...values, treatment: bundle })).toEqual({
      variants: { ...stored.variants, treatment: bundle },
      loaded: { variants: stored.variants },
    });
  });

  it('should send null for a removed target path, and the stored role with a new one', () => {
    const role = { mode: 'new', roleName: 'lc-new' } as const;
    expect(abTestChanges(stored, { ...values, targetPath: ' ', role })).toEqual({
      targetPath: null,
      role,
      loaded: { targetPath: '/shop', roleArn: ROLE_ARN },
    });
  });
});

describe('validateAbTestChanges', () => {
  const incomplete = createAbTest({
    variants: { ...stored.variants, control: null },
    evaluation: { sharedArn: null, controlArn: EVALUATION_ARN, treatmentArn: null },
  });
  const opened = abTestFormValues(incomplete);

  it('should not ask for stored values that are missing while the user leaves them alone', () => {
    const errors = validateAbTestChanges({ ...opened, description: 'Another' }, opened);
    expect(hasAbTestErrors(errors)).toBe(false);
  });

  it('should not ask for a value that went missing elsewhere while the form was open', () => {
    const errors = validateAbTestChanges({ ...opened, description: 'Another' }, values, opened);
    expect(hasAbTestErrors(errors)).toBe(false);
  });

  it('should ask for the missing control once another part of the variants changes', () => {
    const errors = validateAbTestChanges({ ...opened, treatmentPercentage: '30' }, opened);
    expect(errors.control).toBe('Choose a target.');
  });

  it('should refuse to remove the description', () => {
    const errors = validateAbTestChanges({ ...values, description: '' }, values);
    expect(errors.description).toMatch(/^The service cannot remove a description/);
  });
});

describe('describeAbTest', () => {
  it('should name bundles and evaluation configurations by their IDs', () => {
    const texts = describeAbTest({
      ...values,
      control: both,
      treatment: bundle,
      evaluation: {
        isShared: false,
        sharedArn: '',
        controlArn: EVALUATION_ARN,
        treatmentArn: OTHER_EVALUATION_ARN,
      },
    });
    expect(texts).toMatchObject({
      Control: `stable with ${BUNDLE_ID}, version ${VERSION_ID}`,
      Variant: `${BUNDLE_ID}, version ${VERSION_ID}`,
      'Traffic for the variant': '20%',
      'Evaluation configuration': `${EVALUATION_ID} for the control, lc_other-abcdefghij for the variant`,
    });
  });
});
