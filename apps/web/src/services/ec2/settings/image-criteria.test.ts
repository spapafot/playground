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
});
