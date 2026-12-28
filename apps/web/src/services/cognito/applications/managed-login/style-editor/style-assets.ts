import type { StyleAsset, StyleAssetKey } from '../../applications-types';
import { fileExtension } from '../../../image-file';
import type { StyleMode } from './style-settings';

interface AssetCategory {
  category: string;
  label: string;
  /** Lowercase file extensions that Cognito takes for this image. */
  extensions: readonly string[];
}

const PICTURE_EXTENSIONS = ['png', 'svg', 'jpg', 'jpeg'];

export const ASSET_CATEGORIES: readonly AssetCategory[] = [
  { category: 'FORM_LOGO', label: 'Form logo', extensions: PICTURE_EXTENSIONS },
  { category: 'FORM_BACKGROUND', label: 'Form background', extensions: PICTURE_EXTENSIONS },
  { category: 'PAGE_BACKGROUND', label: 'Page background', extensions: PICTURE_EXTENSIONS },
  { category: 'PAGE_HEADER_LOGO', label: 'Header logo', extensions: PICTURE_EXTENSIONS },
  {
    category: 'PAGE_HEADER_BACKGROUND',
    label: 'Header background',
    extensions: PICTURE_EXTENSIONS,
  },
  { category: 'PAGE_FOOTER_LOGO', label: 'Footer logo', extensions: PICTURE_EXTENSIONS },
  {
    category: 'PAGE_FOOTER_BACKGROUND',
    label: 'Footer background',
    extensions: PICTURE_EXTENSIONS,
  },
  { category: 'FAVICON_ICO', label: 'Favicon (ICO)', extensions: ['ico'] },
  { category: 'FAVICON_SVG', label: 'Favicon (SVG)', extensions: ['svg'] },
  {
    category: 'IDP_BUTTON_ICON',
    label: 'Identity provider button icon',
    extensions: ['ico', 'svg'],
  },
  { category: 'EMAIL_GRAPHIC', label: 'Email graphic', extensions: PICTURE_EXTENSIONS },
  { category: 'SMS_GRAPHIC', label: 'SMS graphic', extensions: PICTURE_EXTENSIONS },
  {
    category: 'AUTH_APP_GRAPHIC',
    label: 'Authenticator app graphic',
    extensions: PICTURE_EXTENSIONS,
  },
  { category: 'PASSWORD_GRAPHIC', label: 'Password graphic', extensions: PICTURE_EXTENSIONS },
  { category: 'PASSKEY_GRAPHIC', label: 'Passkey graphic', extensions: PICTURE_EXTENSIONS },
];

export const COLOR_MODE_LABELS: Readonly<Record<string, string>> = {
  LIGHT: 'Light',
  DARK: 'Dark',
  DYNAMIC: 'Browser adaptive',
};

export const ASSET_COLOR_MODES: Readonly<Record<StyleMode, string>> = {
  light: 'LIGHT',
  dark: 'DARK',
};

/** An image for one mode, or for both when the browser chooses. */
export function isShownIn(asset: StyleAsset, mode: StyleMode): boolean {
  return asset.colorMode === ASSET_COLOR_MODES[mode] || asset.colorMode === 'DYNAMIC';
}

/** The image of a category that the pages show in one mode. */
export function findImage(
  assets: readonly StyleAsset[],
  category: string,
  mode: StyleMode,
): StyleAsset | undefined {
  return assets.find(
    (asset) => asset.category === category && asset.resourceId === null && isShownIn(asset, mode),
  );
}

/** Cognito's own limit for the content of one image. */
const MAX_IMAGE_BYTES = 1_000_000;

export function assetKey({ category, colorMode, resourceId }: StyleAssetKey): string {
  return [category, colorMode, resourceId ?? ''].join('/');
}

export function findCategory(category: string): AssetCategory | undefined {
  return ASSET_CATEGORIES.find((candidate) => candidate.category === category);
}

/** "Identity provider button icon (Google)" for the icon of one provider. */
export function assetLabel({ category, resourceId }: StyleAssetKey): string {
  const label = findCategory(category)?.label ?? category;
  return resourceId ? `${label} (${resourceId})` : label;
}

/** The value of AssetExtensionType for a file name. */
export function assetExtension(fileName: string): string {
  const extension = fileExtension(fileName);
  return extension === 'jpg' ? 'JPEG' : extension.toUpperCase();
}

export function validateImage(file: File | null, category: string): string | undefined {
  if (!file) return 'Choose an image.';
  const extensions = findCategory(category)?.extensions ?? [];
  if (!extensions.includes(fileExtension(file.name))) {
    return `Choose a file of one of these types: ${extensions.join(', ')}.`;
  }
  if (file.size === 0) return 'The file is empty.';
  return file.size > MAX_IMAGE_BYTES ? 'The image must be 1 MB or smaller.' : undefined;
}

const MIME_TYPES: Readonly<Record<string, string>> = {
  PNG: 'image/png',
  JPEG: 'image/jpeg',
  SVG: 'image/svg+xml',
  ICO: 'image/x-icon',
  WEBP: 'image/webp',
};

/** Null for an image that Cognito provides: its content is not part of the style. */
export function assetUrl(asset: StyleAsset | undefined): string | null {
  const mimeType = asset && MIME_TYPES[asset.extension];
  return asset?.image && mimeType ? `data:${mimeType};base64,${asset.image}` : null;
}

const BASE64_GROUP_LENGTH = 4;
const BYTES_PER_GROUP = 3;
const BYTES_PER_KILOBYTE = 1000;

/** "1.5 KB • svg" for an image of this style. */
export function assetFileText({ image, extension }: StyleAsset): string {
  const content = (image ?? '').replace(/=+$/, '');
  const bytes = Math.floor((content.length * BYTES_PER_GROUP) / BASE64_GROUP_LENGTH);
  return `${(bytes / BYTES_PER_KILOBYTE).toFixed(1)} KB • ${extension.toLowerCase()}`;
}

function categoryOrder(asset: StyleAsset): number {
  return ASSET_CATEGORIES.findIndex(({ category }) => category === asset.category);
}

/** The images of one mode, in the order of the categories. */
export function imagesOf(assets: readonly StyleAsset[], mode: StyleMode): StyleAsset[] {
  return assets
    .filter((asset) => isShownIn(asset, mode))
    .sort(
      (one, other) =>
        categoryOrder(one) - categoryOrder(other) || assetKey(one).localeCompare(assetKey(other)),
    );
}
