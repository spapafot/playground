import { describe, expect, it } from 'vitest';

import { formatImageCriteria, parseImageCriteria } from './image-criteria';

describe('image criteria', () => {
  it('should read back what it wrote', () => {
    const imageCriteria = [{ ImageProviders: ['amazon'] }, { ImageNames: ['al2023-*'] }];
    expect(parseImageCriteria(formatImageCriteria(imageCriteria))).toEqual({
      imageCriteria,
      error: null,
    });
  });

  it.each(['', '[]', '{}', '{"ImageCriteria": {}}', '{"ImageCriteria": ["amazon"]}'])(
    'should refuse %s',
    (text) => {
      expect(parseImageCriteria(text)).toMatchObject({ imageCriteria: null });
    },
  );

  it.each([
    [
      { ImageName: ['al2023-*'] },
      'Criterion 2: EC2 has no condition "ImageName". The conditions are ImageProviders, MarketplaceProductCodes, ImageNames, CreationDateCondition, DeprecationTimeCondition, ImageWatermarks.',
    ],
    [
      { ImageNames: [] },
      'Criterion 2: ImageNames is empty. Enter at least one value, or leave the condition out.',
    ],
    [
      { ImageWatermarks: [{}] },
      'Criterion 2: ImageWatermarks is empty. Enter at least one value, or leave the condition out.',
    ],
    [{}, 'Criterion 2 has no conditions.'],
  ])('should say what is wrong with the criterion %j', (criterion, error) => {
    const text = JSON.stringify({ ImageCriteria: [{ ImageProviders: ['amazon'] }, criterion] });
    expect(parseImageCriteria(text)).toEqual({ imageCriteria: null, error });
  });
});
