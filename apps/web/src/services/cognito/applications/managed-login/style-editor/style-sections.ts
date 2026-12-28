import {
  borderRadius,
  choice,
  color,
  type ChoiceField,
  type FieldGroup,
  type FieldSet,
  fieldsOf,
  group,
  type NumberField,
  pathsOf,
  type StyleSection,
  toggle,
} from './style-fields';
import { hasModes } from './style-settings';

const MAX_BORDER_WIDTH = 20;

export const DISPLAY_MODE_PATH = 'categories.global.colorSchemeMode';
const FORM_LOGO_ENABLED = 'components.form.logo.enabled';
const FORM_LOGO_INCLUSION = 'components.form.logo.formInclusion';
const HEADER_ENABLED = 'categories.global.pageHeader.enabled';
const FOOTER_ENABLED = 'categories.global.pageFooter.enabled';

const DISPLAY_MODE = choice('Display mode', DISPLAY_MODE_PATH, [
  { label: 'Light mode only', value: 'LIGHT' },
  { label: 'Dark mode only', value: 'DARK' },
  { label: 'Browser adaptive', value: 'DYNAMIC' },
]);
const SPACING = choice('Spacing', 'categories.global.spacingDensity', [
  { label: 'Regular', value: 'REGULAR' },
  { label: 'Compact', value: 'COMPACT' },
]);
const HORIZONTAL_ALIGNMENT = choice('Horizontal alignment', 'categories.form.location.horizontal', [
  { label: 'Start', value: 'START' },
  { label: 'Center', value: 'CENTER' },
  { label: 'End', value: 'END' },
]);
const FORM_LOGO: ChoiceField = {
  kind: 'choice',
  label: 'Form logo',
  options: [
    {
      label: 'Within the form',
      settings: { [FORM_LOGO_ENABLED]: true, [FORM_LOGO_INCLUSION]: 'IN' },
    },
    {
      label: 'Outside of the form',
      settings: { [FORM_LOGO_ENABLED]: true, [FORM_LOGO_INCLUSION]: 'OUT' },
    },
    { label: 'No logo', settings: { [FORM_LOGO_ENABLED]: false } },
  ],
};
const PAGE_BACKGROUND_IMAGE = 'components.pageBackground.image.enabled';

const PAGE_BACKGROUND = group(
  'Page background',
  {
    kind: 'switches',
    label: 'Background type',
    switches: [{ label: 'Show image', path: PAGE_BACKGROUND_IMAGE }],
  },
  {
    kind: 'image',
    label: 'Page background image',
    category: 'PAGE_BACKGROUND',
    shownWhen: PAGE_BACKGROUND_IMAGE,
  },
  color('Page background color', 'components.pageBackground.$mode.color'),
);

function borderWidth(path: string): NumberField {
  return { kind: 'number', label: 'Border width', paths: [path], max: MAX_BORDER_WIDTH };
}

const STATE_TITLES = {
  defaults: 'Default state',
  hover: 'Hover state',
  active: 'Active state',
} as const;
type StateKey = keyof typeof STATE_TITLES;

/** Background, text and border of an element in some of its states. */
function stateColors(
  path: string,
  states: readonly StateKey[],
  { hasBorder }: { hasBorder: boolean },
): FieldSet[] {
  return states.map((state) => ({
    title: STATE_TITLES[state],
    fields: [
      color('Background', `${path}.$mode.${state}.backgroundColor`),
      color('Text', `${path}.$mode.${state}.textColor`),
      ...(hasBorder ? [color('Border', `${path}.$mode.${state}.borderColor`)] : []),
    ],
  }));
}

const BUTTON_STATES: readonly StateKey[] = ['defaults', 'hover', 'active'];

function alertColors(title: string, key: string): FieldSet {
  const path = `components.alert.$mode.${key}`;
  return {
    title,
    fields: [
      color('Background', `${path}.backgroundColor`),
      color('Border', `${path}.borderColor`),
    ],
  };
}

function statusColors(title: string, key: string): FieldSet {
  const path = `componentClasses.statusIndicator.$mode.${key}`;
  return {
    title,
    fields: [
      color('Indicator', `${path}.indicatorColor`),
      color('Background', `${path}.backgroundColor`),
      color('Border', `${path}.borderColor`),
    ],
  };
}

/** The bar above or below the form. */
function pageBar(name: 'header' | 'footer'): FieldGroup {
  const isHeader = name === 'header';
  const path = isHeader ? 'components.pageHeader' : 'components.pageFooter';
  const categoryPrefix = isHeader ? 'PAGE_HEADER' : 'PAGE_FOOTER';
  const title = isHeader ? 'Header' : 'Footer';
  return group(
    title,
    toggle(`Include ${name}`, isHeader ? HEADER_ENABLED : FOOTER_ENABLED),
    toggle('Show logo', `${path}.logo.enabled`),
    {
      kind: 'image',
      label: `${title} logo`,
      category: `${categoryPrefix}_LOGO`,
      shownWhen: `${path}.logo.enabled`,
    },
    toggle('Show background image', `${path}.backgroundImage.enabled`),
    {
      kind: 'image',
      label: `${title} background image`,
      category: `${categoryPrefix}_BACKGROUND`,
      shownWhen: `${path}.backgroundImage.enabled`,
    },
    color('Background color', `${path}.$mode.background.color`),
    color('Border color', `${path}.$mode.borderColor`),
  );
}

/*
 * A setting has a field only when its values are known and Cognito uses it. The vertical alignment
 * and the authentication behavior have undocumented values, and Cognito does not use the
 * instructions and the language selector yet. The section "JSON" shows them all.
 */

/** Its fields also stand in one of the other sections. */
export const QUICK_SETUP: StyleSection = {
  id: 'quick-setup',
  title: 'Quick setup',
  description: '',
  groups: [
    group(
      'Overall look and feel',
      DISPLAY_MODE,
      SPACING,
      borderRadius(
        'componentClasses.buttons.borderRadius',
        'componentClasses.input.borderRadius',
        'componentClasses.dropDown.borderRadius',
        'components.form.borderRadius',
      ),
    ),
    PAGE_BACKGROUND,
    group(
      'Forms',
      HORIZONTAL_ALIGNMENT,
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
      color('Primary button label color', 'components.primaryButton.$mode.defaults.textColor'),
    ),
    group('Global header', toggle('Include header', HEADER_ENABLED)),
    group('Global footer', toggle('Include footer', FOOTER_ENABLED)),
  ],
};

export const FOUNDATION: readonly StyleSection[] = [
  {
    id: 'general-styles',
    title: 'General styles',
    description: 'Branding settings for the overall style.',
    groups: [
      group('Functions', DISPLAY_MODE),
      group('Page layout', SPACING, {
        kind: 'switches',
        label: 'Additional items',
        switches: [
          { label: 'Header', path: HEADER_ENABLED },
          { label: 'Footer', path: FOOTER_ENABLED },
        ],
      }),
    ],
  },
  {
    id: 'form-behavior',
    title: 'Form behavior',
    description: 'Branding settings for form alignment, display style, and timeouts.',
    groups: [
      group(
        'Form layout',
        HORIZONTAL_ALIGNMENT,
        toggle('Show graphics', 'categories.form.displayGraphics'),
      ),
    ],
  },
];

export const COMPONENTS: readonly StyleSection[] = [
  {
    id: 'buttons',
    title: 'Buttons',
    description: 'Customize the buttons that initiate actions in the UI.',
    elements: ['buttons'],
    groups: [
      group('Style', borderRadius('componentClasses.buttons.borderRadius')),
      {
        title: 'Primary button color',
        variant: 'Primary',
        sets: [
          ...stateColors('components.primaryButton', BUTTON_STATES, { hasBorder: false }),
          {
            title: 'Disabled state',
            fields: [
              color('Background', 'components.primaryButton.$mode.disabled.backgroundColor'),
              color('Border', 'components.primaryButton.$mode.disabled.borderColor'),
            ],
          },
        ],
      },
      {
        title: 'Secondary button color',
        variant: 'Secondary',
        sets: stateColors('components.secondaryButton', BUTTON_STATES, { hasBorder: true }),
      },
      {
        title: 'Identity provider button color',
        variant: 'Provider',
        sets: [
          { fields: [toggle('Show icons', 'componentClasses.idpButtons.icons.enabled')] },
          ...stateColors('components.idpButton.standard', BUTTON_STATES, { hasBorder: true }),
        ],
      },
    ],
  },
  {
    id: 'divider',
    title: 'Divider',
    description: 'Customize the dividers that separate groups of items in several components.',
    elements: ['divider'],
    groups: [group('Color', color('Border', 'componentClasses.divider.$mode.borderColor'))],
  },
  {
    id: 'favicon',
    title: 'Favicon',
    description: "Customize the icon that displays in users' browser tabs.",
    elements: ['favicon'],
    groups: [
      group(
        'Icon',
        choice('File types', 'components.favicon.enabledTypes', [
          { label: 'ICO and SVG', value: ['ICO', 'SVG'] },
          { label: 'ICO only', value: ['ICO'] },
          { label: 'SVG only', value: ['SVG'] },
        ]),
        { kind: 'image', label: 'ICO file', category: 'FAVICON_ICO' },
        { kind: 'image', label: 'SVG file', category: 'FAVICON_SVG' },
      ),
    ],
  },
  {
    id: 'focus-state',
    title: 'Focus state',
    description:
      'Customize the focus rings that display around interactive elements in a focus state.',
    elements: ['focus'],
    groups: [group('Color', color('Border', 'componentClasses.focusState.$mode.borderColor'))],
  },
  {
    id: 'form-container',
    title: 'Form container',
    description: 'Customize the form containers that group input items together.',
    groups: [
      group(
        'Style',
        borderRadius('components.form.borderRadius'),
        borderWidth('components.form.borderWidth'),
      ),
      group('Logo', FORM_LOGO, {
        kind: 'image',
        label: 'Form logo image',
        category: 'FORM_LOGO',
        shownWhen: FORM_LOGO_ENABLED,
      }),
      group(
        'Background',
        toggle('Show background image', 'components.form.backgroundImage.enabled'),
        {
          kind: 'image',
          label: 'Form background image',
          category: 'FORM_BACKGROUND',
          shownWhen: 'components.form.backgroundImage.enabled',
        },
        color('Background color', 'components.form.$mode.backgroundColor'),
        color('Border color', 'components.form.$mode.borderColor'),
      ),
    ],
  },
  {
    id: 'indications',
    title: 'Indications',
    description: 'Customize indicators, instructional text that accompanies user input.',
    elements: ['alerts', 'statuses'],
    groups: [
      group('Style', borderRadius('components.alert.borderRadius')),
      {
        title: 'Alert color',
        variant: 'Alerts',
        sets: [
          alertColors('Error', 'error'),
          alertColors('Info', 'info'),
          alertColors('Success', 'success'),
          alertColors('Warning', 'warning'),
        ],
      },
      {
        title: 'Status indicator color',
        variant: 'Status indicators',
        sets: [
          statusColors('Error', 'error'),
          statusColors('Success', 'success'),
          statusColors('Warning', 'warning'),
          {
            title: 'Pending',
            fields: [
              color('Indicator', 'componentClasses.statusIndicator.$mode.pending.indicatorColor'),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'option-controls',
    title: 'Option controls',
    description: 'Customize the option controls that indicate a user choice.',
    elements: ['options'],
    groups: [
      {
        title: 'Option control color',
        sets: [
          {
            title: STATE_TITLES.defaults,
            fields: [
              color('Background', 'componentClasses.optionControls.$mode.defaults.backgroundColor'),
              color('Border', 'componentClasses.optionControls.$mode.defaults.borderColor'),
            ],
          },
          {
            title: 'Selected state',
            fields: [
              color('Background', 'componentClasses.optionControls.$mode.selected.backgroundColor'),
              color('Foreground', 'componentClasses.optionControls.$mode.selected.foregroundColor'),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'page-background',
    title: 'Page background',
    description:
      'Set the image or color background that your managed login page displays on all pages.',
    groups: [PAGE_BACKGROUND],
  },
  {
    id: 'input',
    title: 'Input',
    description: 'Customize the input fields that users can fill or select a value from.',
    elements: ['input', 'dropdown'],
    groups: [
      {
        title: 'Input fields',
        variant: 'Input',
        sets: [
          {
            fields: [
              borderRadius('componentClasses.input.borderRadius'),
              color('Background', 'componentClasses.input.$mode.defaults.backgroundColor'),
              color('Border', 'componentClasses.input.$mode.defaults.borderColor'),
              color('Placeholder', 'componentClasses.input.$mode.placeholderColor'),
            ],
          },
        ],
      },
      {
        title: 'Dropdown items',
        variant: 'Dropdown',
        sets: [
          { fields: [borderRadius('componentClasses.dropDown.borderRadius')] },
          {
            title: STATE_TITLES.defaults,
            fields: [
              color('Background', 'componentClasses.dropDown.$mode.defaults.itemBackgroundColor'),
            ],
          },
          {
            title: STATE_TITLES.hover,
            fields: [
              color('Background', 'componentClasses.dropDown.$mode.hover.itemBackgroundColor'),
              color('Text', 'componentClasses.dropDown.$mode.hover.itemTextColor'),
              color('Border', 'componentClasses.dropDown.$mode.hover.itemBorderColor'),
            ],
          },
          {
            title: 'Match state',
            fields: [
              color('Background', 'componentClasses.dropDown.$mode.match.itemBackgroundColor'),
              color('Text', 'componentClasses.dropDown.$mode.match.itemTextColor'),
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'link',
    title: 'Link',
    description: 'Apply styles to the text that displays near input fields.',
    elements: ['links'],
    groups: [
      {
        title: 'Link color',
        sets: [
          {
            title: STATE_TITLES.defaults,
            fields: [color('Text', 'componentClasses.link.$mode.defaults.textColor')],
          },
          {
            title: STATE_TITLES.hover,
            fields: [color('Text', 'componentClasses.link.$mode.hover.textColor')],
          },
        ],
      },
    ],
  },
  {
    id: 'page-text',
    title: 'Text for pages',
    description: 'Apply styles to managed login page text.',
    groups: [
      group(
        'Text color',
        color('Heading', 'components.pageText.$mode.headingColor'),
        color('Description', 'components.pageText.$mode.descriptionColor'),
        color('Body text', 'components.pageText.$mode.bodyColor'),
      ),
    ],
  },
  {
    id: 'field-text',
    title: 'Text for fields',
    description: 'Apply styles to the text that displays near input fields.',
    elements: ['fieldText'],
    groups: [
      group(
        'Text color',
        color('Label', 'componentClasses.inputLabel.$mode.textColor'),
        color('Description', 'componentClasses.inputDescription.$mode.textColor'),
      ),
    ],
  },
];

/** In the settings menu only while the style has the bar. */
export const PAGE_BARS: readonly { section: StyleSection; shownWhen: string }[] = [
  {
    shownWhen: HEADER_ENABLED,
    section: {
      id: 'global-header',
      title: 'Global header',
      description: 'Customize the bar above the form.',
      groups: [pageBar('header')],
    },
  },
  {
    shownWhen: FOOTER_ENABLED,
    section: {
      id: 'global-footer',
      title: 'Global footer',
      description: 'Customize the bar below the form.',
      groups: [pageBar('footer')],
    },
  },
];

export const ALL_SECTIONS: readonly StyleSection[] = [
  QUICK_SETUP,
  ...FOUNDATION,
  ...COMPONENTS,
  ...PAGE_BARS.map(({ section }) => section),
];

/** Whether some of the settings of a section have a value for each color mode. */
export function hasModeFields(section: StyleSection): boolean {
  return fieldsOf(section).some((field) => pathsOf(field).some(hasModes));
}
