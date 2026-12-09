import { createElement } from 'react';

import { LUCIDE_GLYPHS, type IconNode } from './lucide-glyphs';

/**
 * Filled carets for the table sort buttons, drawn for the kit (Lucide has no filled triangle).
 * The console's tables show a filled triangle; these are plain geometric shapes.
 */
const KIT_GLYPHS = {
  'caret-down': [['path', { d: 'M6 9h12l-6 7z' }]],
  'caret-up': [['path', { d: 'M6 15h12l-6-7z' }]],
  'caret-up-down': [
    ['path', { d: 'M8 10h8l-4-5z' }],
    ['path', { d: 'M8 14h8l-4 5z' }],
  ],
} as const satisfies Record<string, readonly IconNode[]>;

type KitGlyphName = keyof typeof KIT_GLYPHS;

export type IconName = keyof typeof LUCIDE_GLYPHS | KitGlyphName;

const DEFAULT_ICON_SIZE = 16;

export interface IconProps {
  name: IconName;
  /** Width and height in pixels. */
  size?: number;
  /** Accessible name. Without one the icon is decorative and hidden from assistive technology. */
  label?: string;
  /** Turns the icon continuously, for a pending state. Stops when the user prefers less motion. */
  spin?: boolean;
}

function isKitGlyph(name: IconName): name is KitGlyphName {
  return name in KIT_GLYPHS;
}

/**
 * An inline SVG icon. Lucide glyphs are stroked with currentColor; the kit's carets are filled.
 * The class avoids "amplify" on purpose: the Amplify base layer unsets every such element,
 * which would also drop the SVG's fill and stroke attributes.
 */
export function Icon({ name, size = DEFAULT_ICON_SIZE, label, spin = false }: IconProps) {
  const isFilled = isKitGlyph(name);
  const nodes: readonly IconNode[] = isFilled ? KIT_GLYPHS[name] : LUCIDE_GLYPHS[name];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke={isFilled ? 'none' : 'currentColor'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={spin ? 'playground-glyph playground-glyph--spin' : 'playground-glyph'}
      focusable="false"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-icon={name}
    >
      {nodes.map(([tag, attributes], index) => createElement(tag, { key: index, ...attributes }))}
    </svg>
  );
}
