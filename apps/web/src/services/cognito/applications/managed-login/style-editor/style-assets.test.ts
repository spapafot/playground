import { describe, expect, it } from 'vitest';

import { createStyleAsset } from '../../applications-test-data';
import { assetExtension, assetLabel, assetUrl, validateImage } from './style-assets';

const ONE_MEGABYTE = 1_000_000;

function file(name: string, size = 3): File {
  return new File([new Uint8Array(size)], name);
}

describe('validateImage', () => {
  it.each([
    ['FORM_LOGO', file('logo.JPG')],
    ['FAVICON_ICO', file('favicon.ico')],
    ['IDP_BUTTON_ICON', file('google.svg')],
    ['PAGE_BACKGROUND', file('page.png', ONE_MEGABYTE)],
  ])('should accept a file that Cognito takes for %s', (category, image) => {
    expect(validateImage(image, category)).toBeUndefined();
  });

  it.each([
    ['no file', null, 'FORM_LOGO', 'Choose an image.'],
    [
      'another type',
      file('favicon.png'),
      'FAVICON_ICO',
      'Choose a file of one of these types: ico.',
    ],
    ['an empty file', file('logo.png', 0), 'FORM_LOGO', 'The file is empty.'],
    [
      'a file that is too large',
      file('logo.png', ONE_MEGABYTE + 1),
      'FORM_LOGO',
      'The image must be 1 MB or smaller.',
    ],
  ])('should refuse %s', (_case, image, category, message) => {
    expect(validateImage(image, category)).toBe(message);
  });
});

describe('assetExtension', () => {
  it.each([
    ['logo.jpg', 'JPEG'],
    ['logo.jpeg', 'JPEG'],
    ['logo.v2.svg', 'SVG'],
  ])('should name the type of %s as Cognito does', (name, expected) => {
    expect(assetExtension(name)).toBe(expected);
  });
});

describe('assetLabel', () => {
  it('should name the provider of a button icon', () => {
    expect(
      assetLabel(createStyleAsset({ category: 'IDP_BUTTON_ICON', resourceId: 'Google' })),
    ).toBe('Identity provider button icon (Google)');
  });
});

describe('assetUrl', () => {
  it('should build a data URL for an image of the style', () => {
    expect(assetUrl(createStyleAsset({ image: 'AQID' }))).toBe('data:image/svg+xml;base64,AQID');
  });

  it('should answer null for an image that Cognito provides', () => {
    expect(assetUrl(createStyleAsset())).toBeNull();
  });
});
