import { describe, expect, it } from 'vitest';
import { isPublicParameter, publicServicePath, storedName } from './parameter-names.js';

describe('storedName', () => {
  it('should drop the leading slash of a name with one level', () => {
    expect(storedName('/key')).toBe('key');
  });

  it('should keep a name with several levels and a name without a slash', () => {
    expect(storedName('/app/prod/url')).toBe('/app/prod/url');
    expect(storedName('app.key')).toBe('app.key');
  });
});

describe('isPublicParameter', () => {
  it('should find only the names below /aws/', () => {
    expect(isPublicParameter('/aws/service/ecs/ami')).toBe(true);
    expect(isPublicParameter('/app/aws/url')).toBe(false);
    expect(isPublicParameter('/awsome/url')).toBe(false);
  });
});

describe('publicServicePath', () => {
  it('should put the service below the public root', () => {
    expect(publicServicePath('ecs')).toBe('/aws/service/ecs');
  });
});
