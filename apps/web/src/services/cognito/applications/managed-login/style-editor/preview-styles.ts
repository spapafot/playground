import type { CSSProperties } from 'react';

import type { StyleAsset } from '../../applications-types';
import { assetUrl, findImage } from './style-assets';
import { type StyleMode, toCssColor } from './style-settings';
import type { StyleDraft } from './use-style-draft';

/** Reads the settings of a style for the preview, in one mode. */
export interface PreviewValues {
  color: (path: string) => string | undefined;
  size: (path: string) => number;
  isOn: (path: string) => boolean;
  choice: (path: string) => string;
  /** The data URL of an image of this style; null for one that Cognito provides. */
  image: (category: string) => string | null;
}

export function previewValues(
  draft: StyleDraft,
  mode: StyleMode,
  assets: readonly StyleAsset[],
): PreviewValues {
  return {
    color: (path) => toCssColor(String(draft.valueOf(path, mode) ?? '')),
    size: (path) => {
      const value = draft.valueOf(path, mode);
      return typeof value === 'number' ? value : 0;
    },
    isOn: (path) => draft.valueOf(path, mode) === true,
    choice: (path) => String(draft.valueOf(path, mode) ?? ''),
    image: (category) => assetUrl(findImage(assets, category, mode)),
  };
}

const FLEX_ALIGNMENT: Readonly<Record<string, CSSProperties['justifyContent']>> = {
  START: 'flex-start',
  CENTER: 'center',
  END: 'flex-end',
};

export function alignment(value: string): CSSProperties['justifyContent'] {
  return FLEX_ALIGNMENT[value] ?? 'center';
}

const VERTICAL_ALIGNMENT: Readonly<Record<string, CSSProperties['alignItems']>> = {
  TOP: 'flex-start',
  CENTER: 'center',
  BOTTOM: 'flex-end',
};

export function verticalAlignment(value: string): CSSProperties['alignItems'] {
  return VERTICAL_ALIGNMENT[value] ?? 'center';
}

/** A color with an image above it, when the style has an image of its own and shows it. */
export function background(
  color: string | undefined,
  image: string | null,
  isImageShown: boolean,
): CSSProperties {
  if (!image || !isImageShown) return { backgroundColor: color };
  return {
    backgroundColor: color,
    backgroundImage: `url("${image}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

export type ButtonPath =
  'components.primaryButton' | 'components.secondaryButton' | 'components.idpButton.standard';
export type ButtonState = 'defaults' | 'hover' | 'active' | 'disabled';

/** The console shows this text in gray, whatever the style has as its color. */
const DISABLED_TEXT_COLOR = '#8c8c94';

export function buttonStyle(
  values: PreviewValues,
  path: ButtonPath,
  state: ButtonState = 'defaults',
): CSSProperties {
  const colors = `${path}.$mode.${state}`;
  const backgroundColor = values.color(`${colors}.backgroundColor`);
  return {
    padding: '6px 20px',
    textAlign: 'center',
    fontWeight: 700,
    backgroundColor,
    color: state === 'disabled' ? DISABLED_TEXT_COLOR : values.color(`${colors}.textColor`),
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: values.color(`${colors}.borderColor`) ?? backgroundColor,
    borderRadius: values.size('componentClasses.buttons.borderRadius'),
  };
}

export function inputStyle(values: PreviewValues): CSSProperties {
  return {
    padding: '6px 12px',
    backgroundColor: values.color('componentClasses.input.$mode.defaults.backgroundColor'),
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: values.color('componentClasses.input.$mode.defaults.borderColor'),
    borderRadius: values.size('componentClasses.input.borderRadius'),
    color: values.color('componentClasses.input.$mode.placeholderColor'),
  };
}
