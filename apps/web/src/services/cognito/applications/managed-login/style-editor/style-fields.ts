import { type SettingValue, toStoredColor } from './style-settings';

export interface ColorField {
  kind: 'color';
  label: string;
  /** More than one when the field sets the same color in several places. */
  paths: readonly string[];
}

export interface NumberField {
  kind: 'number';
  label: string;
  paths: readonly string[];
  max: number;
}

export interface SwitchField {
  kind: 'switch';
  label: string;
  paths: readonly string[];
}

export interface ChoiceOption {
  label: string;
  value: string | readonly string[];
}

export interface ChoiceField {
  kind: 'choice';
  label: string;
  paths: readonly string[];
  options: readonly ChoiceOption[];
}

export type StyleField = ColorField | NumberField | SwitchField | ChoiceField;

export interface FieldGroup {
  title?: string;
  fields: readonly StyleField[];
}

export interface StyleSection {
  id: string;
  title: string;
  groups: readonly FieldGroup[];
}

const MAX_BORDER_RADIUS = 100;
const MAX_BORDER_WIDTH = 20;

function color(label: string, ...paths: string[]): ColorField {
  return { kind: 'color', label, paths };
}

function toggle(label: string, path: string): SwitchField {
  return { kind: 'switch', label, paths: [path] };
}

function borderRadius(...paths: string[]): NumberField {
  return { kind: 'number', label: 'Border radius (px)', paths, max: MAX_BORDER_RADIUS };
}

const HORIZONTAL_OPTIONS: readonly ChoiceOption[] = [
  { label: 'Left', value: 'START' },
  { label: 'Center', value: 'CENTER' },
  { label: 'Right', value: 'END' },
];

function horizontal(label: string, path: string): ChoiceField {
  return { kind: 'choice', label, paths: [path], options: HORIZONTAL_OPTIONS };
}

const DISPLAY_MODE: ChoiceField = {
  kind: 'choice',
  label: 'Display mode',
  paths: ['categories.global.colorSchemeMode'],
  options: [
    { label: 'Light', value: 'LIGHT' },
    { label: 'Dark', value: 'DARK' },
    { label: 'Browser adaptive', value: 'DYNAMIC' },
  ],
};
const SPACING: ChoiceField = {
  kind: 'choice',
  label: 'Spacing',
  paths: ['categories.global.spacingDensity'],
  options: [
    { label: 'Regular', value: 'REGULAR' },
    { label: 'Compact', value: 'COMPACT' },
  ],
};
const PAGE_BACKGROUND_IMAGE = toggle('Show image', 'components.pageBackground.image.enabled');
const PAGE_BACKGROUND_COLOR = color(
  'Page background color',
  'components.pageBackground.$mode.color',
);
const FORM_ALIGNMENT = horizontal('Horizontal alignment', 'categories.form.location.horizontal');
const FORM_LOGO = toggle('Form logo', 'components.form.logo.enabled');
const HEADER_LOGO = toggle('Header logo', 'components.pageHeader.logo.enabled');
const HEADER_COLOR = color(
  'Header background color',
  'components.pageHeader.$mode.background.color',
);

const BUTTON_STATES = [
  ['default', 'defaults'],
  ['hover', 'hover'],
  ['active', 'active'],
] as const;

/** Background, text and border of a button in each of its states. */
function buttonColors(path: string, { hasBorder }: { hasBorder: boolean }): ColorField[] {
  return BUTTON_STATES.flatMap(([state, key]) => [
    color(`Background color (${state})`, `${path}.$mode.${key}.backgroundColor`),
    color(`Text color (${state})`, `${path}.$mode.${key}.textColor`),
    ...(hasBorder ? [color(`Border color (${state})`, `${path}.$mode.${key}.borderColor`)] : []),
  ]);
}

function alertColors(name: string, key: string): ColorField[] {
  return [
    color(`${name} background color`, `components.alert.$mode.${key}.backgroundColor`),
    color(`${name} border color`, `components.alert.$mode.${key}.borderColor`),
  ];
}

function statusColors(name: string, key: string): ColorField[] {
  const path = `componentClasses.statusIndicator.$mode.${key}`;
  return [
    color(`${name} indicator color`, `${path}.indicatorColor`),
    color(`${name} background color`, `${path}.backgroundColor`),
    color(`${name} border color`, `${path}.borderColor`),
  ];
}

/** The bar above or below the form. */
function pageBar(id: string, name: 'header' | 'footer', path: string): StyleSection {
  return {
    id,
    title: `Global ${name}`,
    groups: [
      {
        fields: [
          toggle(`Show ${name}`, `categories.global.${id}.enabled`),
          color(`Background color`, `${path}.$mode.background.color`),
          color('Border color', `${path}.$mode.borderColor`),
          toggle('Show background image', `${path}.backgroundImage.enabled`),
          toggle('Show logo', `${path}.logo.enabled`),
          horizontal('Logo alignment', `${path}.logo.location`),
        ],
      },
    ],
  };
}

/** The questions of the console's quick setup. Each field also stands in one of the sections. */
export const QUICK_SETUP: readonly StyleSection[] = [
  {
    id: 'look',
    title: 'What should be the overall look and feel?',
    groups: [
      {
        fields: [
          DISPLAY_MODE,
          SPACING,
          borderRadius(
            'componentClasses.buttons.borderRadius',
            'componentClasses.input.borderRadius',
            'componentClasses.dropDown.borderRadius',
            'components.form.borderRadius',
          ),
        ],
      },
    ],
  },
  {
    id: 'page',
    title: 'How should the page background look?',
    groups: [{ fields: [PAGE_BACKGROUND_IMAGE, PAGE_BACKGROUND_COLOR] }],
  },
  {
    id: 'forms',
    title: 'How should forms look?',
    groups: [
      {
        fields: [
          FORM_ALIGNMENT,
          FORM_LOGO,
          color(
            'Primary branding color',
            'components.primaryButton.$mode.defaults.backgroundColor',
            'components.secondaryButton.$mode.defaults.borderColor',
            'components.secondaryButton.$mode.defaults.textColor',
            'componentClasses.link.$mode.defaults.textColor',
            'componentClasses.focusState.$mode.borderColor',
            'componentClasses.optionControls.$mode.selected.backgroundColor',
          ),
        ],
      },
    ],
  },
  {
    id: 'headers',
    title: 'How should headers look?',
    groups: [{ fields: [HEADER_LOGO, HEADER_COLOR] }],
  },
];

export const FOUNDATION: readonly StyleSection[] = [
  { id: 'app-style', title: 'App style', groups: [{ fields: [DISPLAY_MODE, SPACING] }] },
  {
    id: 'form-behavior',
    title: 'Form behavior',
    groups: [
      {
        fields: [
          FORM_ALIGNMENT,
          toggle('Show graphics', 'categories.form.displayGraphics'),
          toggle('Show instructions', 'categories.form.instructions.enabled'),
          toggle('Show language selector', 'categories.form.languageSelector.enabled'),
        ],
      },
    ],
  },
];

export const COMPONENTS: readonly StyleSection[] = [
  {
    id: 'buttons',
    title: 'Buttons',
    groups: [
      { fields: [borderRadius('componentClasses.buttons.borderRadius')] },
      {
        title: 'Primary button',
        fields: [
          ...buttonColors('components.primaryButton', { hasBorder: false }),
          color(
            'Background color (disabled)',
            'components.primaryButton.$mode.disabled.backgroundColor',
          ),
          color('Text color (disabled)', 'components.primaryButton.$mode.disabled.textColor'),
          color('Border color (disabled)', 'components.primaryButton.$mode.disabled.borderColor'),
        ],
      },
      {
        title: 'Secondary button',
        fields: buttonColors('components.secondaryButton', { hasBorder: true }),
      },
      {
        title: 'Identity provider button',
        fields: [
          toggle('Show icons', 'componentClasses.idpButtons.icons.enabled'),
          ...buttonColors('components.idpButton.standard', { hasBorder: true }),
        ],
      },
    ],
  },
  {
    id: 'divider',
    title: 'Divider',
    groups: [{ fields: [color('Border color', 'componentClasses.divider.$mode.borderColor')] }],
  },
  {
    id: 'dropdown',
    title: 'Dropdown',
    groups: [
      {
        fields: [
          borderRadius('componentClasses.dropDown.borderRadius'),
          color(
            'Item background color',
            'componentClasses.dropDown.$mode.defaults.itemBackgroundColor',
          ),
          color(
            'Item background color (hover)',
            'componentClasses.dropDown.$mode.hover.itemBackgroundColor',
          ),
          color('Item text color (hover)', 'componentClasses.dropDown.$mode.hover.itemTextColor'),
          color(
            'Item border color (hover)',
            'componentClasses.dropDown.$mode.hover.itemBorderColor',
          ),
          color(
            'Item background color (match)',
            'componentClasses.dropDown.$mode.match.itemBackgroundColor',
          ),
          color('Item text color (match)', 'componentClasses.dropDown.$mode.match.itemTextColor'),
        ],
      },
    ],
  },
  {
    id: 'favicon',
    title: 'Favicon',
    groups: [
      {
        fields: [
          {
            kind: 'choice',
            label: 'File types',
            paths: ['components.favicon.enabledTypes'],
            options: [
              { label: 'ICO and SVG', value: ['ICO', 'SVG'] },
              { label: 'ICO only', value: ['ICO'] },
              { label: 'SVG only', value: ['SVG'] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'focus-rings',
    title: 'Focus rings',
    groups: [{ fields: [color('Border color', 'componentClasses.focusState.$mode.borderColor')] }],
  },
  {
    id: 'form-container',
    title: 'Form container',
    groups: [
      {
        fields: [
          borderRadius('components.form.borderRadius'),
          {
            kind: 'number',
            label: 'Border width (px)',
            paths: ['components.form.borderWidth'],
            max: MAX_BORDER_WIDTH,
          },
          color('Background color', 'components.form.$mode.backgroundColor'),
          color('Border color', 'components.form.$mode.borderColor'),
          toggle('Show background image', 'components.form.backgroundImage.enabled'),
          FORM_LOGO,
          horizontal('Logo alignment', 'components.form.logo.location'),
        ],
      },
    ],
  },
  pageBar('pageFooter', 'footer', 'components.pageFooter'),
  pageBar('pageHeader', 'header', 'components.pageHeader'),
  {
    id: 'indications',
    title: 'Indications',
    groups: [
      {
        title: 'Alerts',
        fields: [
          borderRadius('components.alert.borderRadius'),
          ...alertColors('Error', 'error'),
          ...alertColors('Info', 'info'),
          ...alertColors('Success', 'success'),
          ...alertColors('Warning', 'warning'),
        ],
      },
      {
        title: 'Status indicators',
        fields: [
          ...statusColors('Error', 'error'),
          ...statusColors('Success', 'success'),
          ...statusColors('Warning', 'warning'),
          color(
            'Pending indicator color',
            'componentClasses.statusIndicator.$mode.pending.indicatorColor',
          ),
        ],
      },
    ],
  },
  {
    id: 'option-controls',
    title: 'Option controls',
    groups: [
      {
        fields: [
          color(
            'Background color',
            'componentClasses.optionControls.$mode.defaults.backgroundColor',
          ),
          color('Border color', 'componentClasses.optionControls.$mode.defaults.borderColor'),
          color(
            'Background color (selected)',
            'componentClasses.optionControls.$mode.selected.backgroundColor',
          ),
          color(
            'Foreground color (selected)',
            'componentClasses.optionControls.$mode.selected.foregroundColor',
          ),
        ],
      },
    ],
  },
  {
    id: 'page-background',
    title: 'Page background',
    groups: [{ fields: [PAGE_BACKGROUND_IMAGE, PAGE_BACKGROUND_COLOR] }],
  },
  {
    id: 'inputs',
    title: 'Inputs',
    groups: [
      {
        fields: [
          borderRadius('componentClasses.input.borderRadius'),
          color('Background color', 'componentClasses.input.$mode.defaults.backgroundColor'),
          color('Border color', 'componentClasses.input.$mode.defaults.borderColor'),
          color('Placeholder color', 'componentClasses.input.$mode.placeholderColor'),
        ],
      },
    ],
  },
  {
    id: 'link',
    title: 'Link',
    groups: [
      {
        fields: [
          color('Text color', 'componentClasses.link.$mode.defaults.textColor'),
          color('Text color (hover)', 'componentClasses.link.$mode.hover.textColor'),
        ],
      },
    ],
  },
  {
    id: 'page-text',
    title: 'Text for page',
    groups: [
      {
        fields: [
          color('Heading color', 'components.pageText.$mode.headingColor'),
          color('Body color', 'components.pageText.$mode.bodyColor'),
          color('Description color', 'components.pageText.$mode.descriptionColor'),
        ],
      },
    ],
  },
  {
    id: 'field-text',
    title: 'Text for field',
    groups: [
      {
        fields: [
          color('Label color', 'componentClasses.inputLabel.$mode.textColor'),
          color('Description color', 'componentClasses.inputDescription.$mode.textColor'),
        ],
      },
    ],
  },
];

export function fieldsOf(sections: readonly StyleSection[]): StyleField[] {
  return sections.flatMap((section) => section.groups.flatMap((group) => group.fields));
}

/** Why Cognito's pages could not show an entered value; the API does not check it. */
export function fieldError(field: StyleField, value: SettingValue): string | undefined {
  if (field.kind === 'color') {
    return toStoredColor(String(value)) ? undefined : 'Enter a hex color, such as #0972d3.';
  }
  if (field.kind === 'number') {
    const isInRange = typeof value === 'number' && value <= field.max;
    return isInRange ? undefined : `Enter a whole number from 0 to ${field.max}.`;
  }
  return undefined;
}
