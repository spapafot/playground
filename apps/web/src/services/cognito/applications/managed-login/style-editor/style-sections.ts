import {
  borderRadius,
  boxBorderRadius,
  choice,
  color,
  type ChoiceField,
  type FieldSet,
  fieldsOf,
  group,
  pathsOf,
  type ImageField,
  type StyleSection,
  type SwitchesField,
  toggle,
} from './style-fields';
import { hasModes } from './style-settings';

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
const ALIGNMENTS = [
  { label: 'Start', value: 'START' },
  { label: 'Center', value: 'CENTER' },
  { label: 'End', value: 'END' },
];
const HORIZONTAL_ALIGNMENT = choice(
  'Horizontal alignment',
  'categories.form.location.horizontal',
  ALIGNMENTS,
);
/** AWS documents only CENTER; the other two are named as those of the logo's position. */
const VERTICAL_ALIGNMENT = choice('Vertical alignment', 'categories.form.location.vertical', [
  { label: 'Top', value: 'TOP' },
  { label: 'Center', value: 'CENTER' },
  { label: 'Bottom', value: 'BOTTOM' },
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
const FORM_BACKGROUND_IMAGE = 'components.form.backgroundImage.enabled';
const GRAPHICS_ENABLED = 'categories.form.displayGraphics';

function backgroundType(imagePath: string): SwitchesField {
  return {
    kind: 'switches',
    label: 'Background type',
    switches: [{ label: 'Show image', path: imagePath }],
  };
}

function image(label: string, category: string, shownWhen?: string): ImageField {
  return { kind: 'image', label, category, shownWhen };
}

const STATE_TITLES = {
  defaults: 'Default state',
  hover: 'Hover state',
  active: 'Active state',
} as const;
type StateKey = keyof typeof STATE_TITLES;

/** Background, border and text of an element in some of its states. */
function stateColors(
  path: string,
  states: readonly StateKey[],
  { hasBorder }: { hasBorder: boolean },
): FieldSet[] {
  return states.map((state) => ({
    title: STATE_TITLES[state],
    fields: [
      color('Background', `${path}.$mode.${state}.backgroundColor`),
      ...(hasBorder ? [color('Border', `${path}.$mode.${state}.borderColor`)] : []),
      color('Text', `${path}.$mode.${state}.textColor`),
    ],
  }));
}

const BUTTON_STATES: readonly StateKey[] = ['defaults', 'hover', 'active'];

/** The console has one color for the box of a message and for the status beside a field. */
function statusColors(title: string, status: 'success' | 'error'): FieldSet {
  const statusPath = `componentClasses.statusIndicator.$mode.${status}`;
  const alertPath = `components.alert.$mode.${status}`;
  return {
    title,
    fields: [
      color('Icon and status text', `${statusPath}.indicatorColor`),
      color('Border', `${statusPath}.borderColor`, `${alertPath}.borderColor`),
      color('Background', `${statusPath}.backgroundColor`, `${alertPath}.backgroundColor`),
    ],
  };
}

/** The bar above or below the form. */
function pageBar(name: 'header' | 'footer'): StyleSection {
  const isHeader = name === 'header';
  const path = isHeader ? 'components.pageHeader' : 'components.pageFooter';
  const category = isHeader ? 'PAGE_HEADER' : 'PAGE_FOOTER';
  const logoEnabled = `${path}.logo.enabled`;
  const imageEnabled = `${path}.backgroundImage.enabled`;
  return {
    id: `global-${name}`,
    title: `Global ${name}`,
    description: `Customize the bar ${isHeader ? 'above' : 'below'} the form.`,
    elements: [name],
    groups: [
      group(
        'Style',
        {
          kind: 'choice',
          label: 'Logo',
          options: [
            ...ALIGNMENTS.map(({ label, value }) => ({
              label,
              settings: { [logoEnabled]: true, [`${path}.logo.location`]: value },
            })),
            { label: 'No logo', settings: { [logoEnabled]: false } },
          ],
        },
        backgroundType(imageEnabled),
      ),
      group(
        'Asset and color',
        image('Logo image', `${category}_LOGO`, logoEnabled),
        image('Image', `${category}_BACKGROUND`, imageEnabled),
        color('Background color', `${path}.$mode.background.color`),
        color('Border color', `${path}.$mode.borderColor`),
      ),
    ],
  };
}

/*
 * A setting has a field when the console has one for it. The section "JSON" also shows the
 * others, such as the colors of a warning, the width of a border or the order of the sign-in
 * methods.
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
    group(
      'Page background',
      backgroundType(PAGE_BACKGROUND_IMAGE),
      image('Page background image', 'PAGE_BACKGROUND', PAGE_BACKGROUND_IMAGE),
      color('Page background color', 'components.pageBackground.$mode.color'),
    ),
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
      group('Alignment', HORIZONTAL_ALIGNMENT, VERTICAL_ALIGNMENT),
      group(
        'Additional functions',
        choice('Visual display', GRAPHICS_ENABLED, [
          { label: 'Graphical', value: true },
          { label: 'Basic', value: false },
        ]),
      ),
      {
        ...group(
          'Asset',
          image('Email graphic', 'EMAIL_GRAPHIC'),
          image('SMS graphic', 'SMS_GRAPHIC'),
          image('Authenticator app graphic', 'AUTH_APP_GRAPHIC'),
          image('Passkey graphic', 'PASSKEY_GRAPHIC'),
          image('Password graphic', 'PASSWORD_GRAPHIC'),
        ),
        shownWhen: GRAPHICS_ENABLED,
      },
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
    settingsTitle: 'Dividers',
    groups: [
      {
        ...group('Color', color('Color', 'componentClasses.divider.$mode.borderColor')),
        hidesTitle: true,
      },
    ],
  },
  {
    id: 'favicon',
    title: 'Favicon',
    description: "Customize the icon that displays in users' browser tabs.",
    elements: ['favicon'],
    groups: [
      group('Non browser default favicon', {
        kind: 'list',
        label: 'Enabled file types',
        path: 'components.favicon.enabledTypes',
        options: [
          { label: 'SVG', value: 'SVG' },
          { label: 'ICO', value: 'ICO' },
        ],
      }),
      group('Asset', image('SVG favicon', 'FAVICON_SVG'), image('ICO favicon', 'FAVICON_ICO')),
    ],
  },
  {
    id: 'focus-state',
    title: 'Focus state',
    description:
      'Customize the focus rings that display around interactive elements in a focus state.',
    elements: ['focus'],
    groups: [
      {
        ...group('Color', color('Color', 'componentClasses.focusState.$mode.borderColor')),
        hidesTitle: true,
      },
    ],
  },
  {
    id: 'form-container',
    title: 'Form container',
    description: 'Customize the form containers that group input items together.',
    elements: ['form'],
    groups: [
      group(
        'Style',
        boxBorderRadius('components.form.borderRadius'),
        { ...FORM_LOGO, label: 'Logo inclusion' },
        choice('Logo location', 'components.form.logo.position', [
          { label: 'Top of the form', value: 'TOP' },
          { label: 'Bottom of the form', value: 'BOTTOM' },
        ]),
        choice('Logo alignment', 'components.form.logo.location', ALIGNMENTS),
        backgroundType(FORM_BACKGROUND_IMAGE),
      ),
      group(
        'Asset and color',
        image('Logo image', 'FORM_LOGO', FORM_LOGO_ENABLED),
        image('Image', 'FORM_BACKGROUND', FORM_BACKGROUND_IMAGE),
        color('Background color', 'components.form.$mode.backgroundColor'),
        color('Border color', 'components.form.$mode.borderColor'),
      ),
    ],
  },
  {
    id: 'indications',
    title: 'Indications',
    settingsTitle: 'Status indicator',
    description: 'Customize indicators, instructional text that accompanies user input.',
    elements: ['statuses'],
    groups: [
      group('Style', boxBorderRadius('components.alert.borderRadius')),
      {
        title: 'Color',
        sets: [
          statusColors('Success', 'success'),
          statusColors('Error', 'error'),
          {
            title: 'Pending',
            fields: [
              color(
                'Icon and status text',
                'componentClasses.statusIndicator.$mode.pending.indicatorColor',
              ),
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
        title: 'Color',
        sets: [
          {
            title: 'Unselected state',
            fields: [
              color('Background', 'componentClasses.optionControls.$mode.defaults.backgroundColor'),
              color('Border', 'componentClasses.optionControls.$mode.defaults.borderColor'),
            ],
          },
          {
            title: 'Selected state',
            fields: [
              color('Background', 'componentClasses.optionControls.$mode.selected.backgroundColor'),
              color(
                'Foreground (Check / Dot)',
                'componentClasses.optionControls.$mode.selected.foregroundColor',
              ),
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
    groups: [
      group('Style', backgroundType(PAGE_BACKGROUND_IMAGE)),
      group(
        'Asset and color',
        image('Image', 'PAGE_BACKGROUND', PAGE_BACKGROUND_IMAGE),
        color('Background color', 'components.pageBackground.$mode.color'),
      ),
    ],
  },
  {
    id: 'input',
    title: 'Input',
    description: 'Customize the input fields that users can fill or select a value from.',
    settingsTitle: 'Inputs',
    elements: ['input'],
    groups: [
      group(
        'Style',
        boxBorderRadius(
          'componentClasses.input.borderRadius',
          'componentClasses.dropDown.borderRadius',
        ),
      ),
      group(
        'Color',
        color('Placeholder text', 'componentClasses.input.$mode.placeholderColor'),
        color('Border', 'componentClasses.input.$mode.defaults.borderColor'),
        color('Background', 'componentClasses.input.$mode.defaults.backgroundColor'),
      ),
    ],
  },
  {
    id: 'link',
    title: 'Link',
    description: 'Apply styles to the text that displays near input fields.',
    elements: ['links'],
    groups: [
      group(
        'Color',
        color(STATE_TITLES.defaults, 'componentClasses.link.$mode.defaults.textColor'),
        color(STATE_TITLES.hover, 'componentClasses.link.$mode.hover.textColor'),
      ),
    ],
  },
  {
    id: 'page-text',
    title: 'Text for pages',
    description: 'Apply styles to managed login page text.',
    elements: ['pageText'],
    groups: [
      group(
        'Color',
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
        'Color',
        color('Label and value text', 'componentClasses.inputLabel.$mode.textColor'),
        color('Description', 'componentClasses.inputDescription.$mode.textColor'),
      ),
    ],
  },
];

/** In the settings menu only while the style has the bar. */
export const PAGE_BARS: readonly { section: StyleSection; shownWhen: string }[] = [
  { shownWhen: HEADER_ENABLED, section: pageBar('header') },
  { shownWhen: FOOTER_ENABLED, section: pageBar('footer') },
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
