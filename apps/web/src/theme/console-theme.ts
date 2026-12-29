import { applyTheme, type Theme } from '@cloudscape-design/components/theming';

import { BLUE, NEUTRAL, STATUS } from './palette';

const FONT_FAMILY = "'Inter Variable', 'Helvetica Neue', Roboto, Arial, sans-serif";
const FONT_WEIGHT_MEDIUM = '500';
const FONT_WEIGHT_SEMIBOLD = '600';
const CONTROL_RADIUS = '4px';
const CONTAINER_RADIUS = '2px';
const BADGE_RADIUS = '16px';
const FLASHBAR_ACCENT_BORDER_WIDTH = '4px';
const MODAL_OVERLAY = 'rgba(0, 0, 0, 0.7)';

const BLUE_SCALE = {
  50: BLUE.b50,
  100: BLUE.b100,
  400: BLUE.b400,
  600: BLUE.b500,
  700: BLUE.b600,
  800: BLUE.b700,
  900: BLUE.b900,
};

/**
 * Cloudscape derives most of its tokens from these palettes, so remapping them moves tokens
 * that applyTheme does not expose (table headers, tab dividers, ...) to the warm neutrals.
 * Steps without a measured value reuse the nearest measured one.
 */
const REFERENCE_TOKENS: Theme['referenceTokens'] = {
  color: {
    neutral: {
      50: NEUTRAL.n25,
      100: NEUTRAL.n50,
      150: NEUTRAL.n75,
      200: NEUTRAL.n100,
      250: NEUTRAL.n150,
      300: NEUTRAL.n200,
      350: NEUTRAL.n300,
      400: NEUTRAL.n400,
      450: NEUTRAL.n500,
      500: NEUTRAL.n500,
      550: NEUTRAL.n600,
      600: NEUTRAL.n600,
      650: NEUTRAL.n700,
      700: NEUTRAL.n750,
      750: NEUTRAL.n800,
      800: NEUTRAL.n850,
      850: NEUTRAL.n900,
      900: NEUTRAL.n950,
      950: NEUTRAL.n950,
      1000: NEUTRAL.n950,
    },
    primary: BLUE_SCALE,
    info: BLUE_SCALE,
  },
};

export const consoleTheme: Theme = {
  referenceTokens: REFERENCE_TOKENS,
  tokens: {
    fontFamilyBase: FONT_FAMILY,
    fontFamilyHeading: FONT_FAMILY,
    fontWeightHeadingXl: FONT_WEIGHT_MEDIUM,
    fontWeightHeadingL: FONT_WEIGHT_MEDIUM,
    fontWeightHeadingM: FONT_WEIGHT_MEDIUM,
    fontWeightHeadingS: FONT_WEIGHT_MEDIUM,
    fontWeightHeadingXs: FONT_WEIGHT_MEDIUM,
    fontWeightButton: FONT_WEIGHT_MEDIUM,
    fontWeightTabs: FONT_WEIGHT_MEDIUM,
    fontWeightAlertHeader: FONT_WEIGHT_MEDIUM,
    fontWeightFlashbarHeader: FONT_WEIGHT_MEDIUM,
    fontWeightBold: FONT_WEIGHT_SEMIBOLD,
    fontWeightHeavy: FONT_WEIGHT_SEMIBOLD,

    borderRadiusButton: CONTROL_RADIUS,
    borderRadiusInput: CONTROL_RADIUS,
    borderRadiusDropdown: CONTROL_RADIUS,
    borderRadiusItem: CONTROL_RADIUS,
    borderRadiusControlDefaultFocusRing: CONTROL_RADIUS,
    borderRadiusTabsFocusRing: CONTROL_RADIUS,
    borderRadiusSideNavigationItem: CONTROL_RADIUS,
    borderRadiusContainer: CONTAINER_RADIUS,
    borderRadiusAlert: CONTAINER_RADIUS,
    borderRadiusFlashbar: CONTAINER_RADIUS,
    borderRadiusBadge: BADGE_RADIUS,

    colorBackgroundLayoutMain: NEUTRAL.n50,
    colorBackgroundLayoutToolbar: NEUTRAL.n50,
    colorBackgroundLayoutPanel: NEUTRAL.n50,
    colorBackgroundContainerContent: NEUTRAL.white,
    colorBackgroundContainerHeader: NEUTRAL.white,
    colorBorderLayout: NEUTRAL.n200,
    // The toolbar's open side navigation toggle is the lighter blue in the service captures.
    colorBackgroundLayoutToggleSelectedDefault: BLUE.b400,
    colorBackgroundLayoutToggleSelectedHover: BLUE.b500,
    colorBackgroundLayoutToggleSelectedActive: BLUE.b600,
    colorBorderDividerDefault: NEUTRAL.n200,
    colorBorderDividerSecondary: NEUTRAL.n150,

    colorTextBodyDefault: NEUTRAL.n850,
    colorTextBodySecondary: NEUTRAL.n600,
    colorTextHeadingDefault: NEUTRAL.n950,
    colorTextHeadingSecondary: NEUTRAL.n600,
    colorTextLabel: NEUTRAL.n600,
    colorTextGroupLabel: NEUTRAL.n600,
    colorTextFormSecondary: NEUTRAL.n600,
    colorTextEmpty: NEUTRAL.n600,
    colorTextCounter: NEUTRAL.n600,
    colorTextInputPlaceholder: NEUTRAL.n600,
    colorTextBreadcrumbCurrent: NEUTRAL.n600,
    colorTextBreadcrumbIcon: NEUTRAL.n500,
    colorTextAccent: BLUE.b500,

    colorTextLinkDefault: NEUTRAL.n850,
    colorTextLinkHover: BLUE.b500,
    colorTextLinkDecorationDefault: NEUTRAL.n850,
    colorTextLinkDecorationHover: BLUE.b500,
    colorTextLinkSecondaryDefault: NEUTRAL.n850,
    colorTextLinkSecondaryHover: BLUE.b500,
    colorTextLinkInfoDefault: BLUE.b500,
    colorTextLinkInfoHover: BLUE.b600,

    colorBackgroundButtonPrimaryDefault: NEUTRAL.n800,
    colorBackgroundButtonPrimaryHover: NEUTRAL.n750,
    colorBackgroundButtonPrimaryActive: NEUTRAL.n900,
    colorBorderButtonPrimaryDefault: NEUTRAL.n800,
    colorBorderButtonPrimaryHover: NEUTRAL.n750,
    colorBorderButtonPrimaryActive: NEUTRAL.n900,
    colorTextButtonPrimaryDefault: NEUTRAL.n50,
    colorTextButtonPrimaryHover: NEUTRAL.n50,
    colorTextButtonPrimaryActive: NEUTRAL.n50,

    colorBackgroundButtonNormalDefault: NEUTRAL.white,
    colorBackgroundButtonNormalHover: NEUTRAL.n100,
    colorBackgroundButtonNormalActive: NEUTRAL.n150,
    colorBorderButtonNormalDefault: NEUTRAL.n500,
    colorBorderButtonNormalHover: NEUTRAL.n600,
    colorBorderButtonNormalActive: NEUTRAL.n600,
    colorTextButtonNormalDefault: NEUTRAL.n850,
    colorTextButtonNormalHover: NEUTRAL.n950,
    colorTextButtonNormalActive: NEUTRAL.n950,

    colorBackgroundButtonLinkHover: NEUTRAL.n100,
    colorBackgroundButtonLinkActive: NEUTRAL.n150,
    colorTextButtonLinkDefault: NEUTRAL.n850,
    colorTextButtonLinkHover: NEUTRAL.n950,
    colorTextButtonLinkActive: NEUTRAL.n950,
    colorTextLinkButtonNormalDefault: NEUTRAL.n850,
    colorTextLinkButtonNormalHover: NEUTRAL.n950,
    colorTextLinkButtonNormalActive: NEUTRAL.n950,

    colorTextInteractiveDefault: NEUTRAL.n700,
    colorTextInteractiveHover: NEUTRAL.n950,
    colorTextInteractiveActive: NEUTRAL.n950,
    colorTextInteractiveDisabled: NEUTRAL.n400,

    colorBorderItemFocused: BLUE.b500,
    colorBorderInputDefault: NEUTRAL.n500,
    colorBorderInputFocused: BLUE.b500,
    colorBorderControlDefault: NEUTRAL.n500,
    colorBackgroundControlChecked: BLUE.b500,
    colorBackgroundItemSelected: BLUE.b50,
    colorBorderItemSelected: BLUE.b500,
    colorItemSelected: BLUE.b500,

    colorBackgroundDropdownItemHover: NEUTRAL.n100,
    colorBorderDropdownItemHover: NEUTRAL.n300,
    colorBorderDropdownItemFocused: BLUE.b500,
    colorBorderDropdownContainer: NEUTRAL.n300,
    colorBackgroundDropdownItemSelected: BLUE.b50,

    colorTextStatusError: STATUS.error,
    colorTextStatusSuccess: STATUS.success,
    colorTextStatusWarning: STATUS.warning,
    colorTextStatusInfo: STATUS.info,
    colorTextStatusInactive: NEUTRAL.n600,
    colorBorderStatusError: STATUS.error,
    colorBorderStatusSuccess: STATUS.success,
    colorBorderStatusWarning: STATUS.warning,
    colorBorderStatusInfo: STATUS.info,
    colorBackgroundStatusSuccess: STATUS.successBackground,
    colorBackgroundStatusWarning: STATUS.warningBackground,
    colorBackgroundStatusInfo: STATUS.infoBackground,
    colorBackgroundNotificationRed: STATUS.error,
    colorBackgroundNotificationGreen: STATUS.success,
    colorBackgroundNotificationBlue: STATUS.info,

    // Flat banners: tinted background, dark text and a status-colored left border. They
    // rely on the "awsui-one-theme" body class, which switches off Cloudscape's dark
    // flashbar context.
    colorBackgroundFlashbarInfo: STATUS.infoBackground,
    colorBackgroundFlashbarSuccess: STATUS.successBackground,
    colorBackgroundFlashbarWarning: STATUS.warningBackground,
    colorBackgroundFlashbarError: STATUS.errorBackground,
    colorTextNotificationDefault: NEUTRAL.n800,
    colorTextNotificationYellow: NEUTRAL.n800,
    // Grey badges take their text from the notification color above, which is dark on a dark
    // background; the console's badge is light grey with body text (S3 "All AWS Regions").
    colorBackgroundBadgeGrey: NEUTRAL.n150,
    colorTextBadgeGrey: NEUTRAL.n850,
    colorTextBadgeGreen: NEUTRAL.white,
    // A blue badge is light blue with blue text (Parameter Store "Premium")
    colorBackgroundBadgeBlue: BLUE.b100,
    colorTextBadgeBlue: BLUE.b500,
    borderWidthFlashbarInlineStart: FLASHBAR_ACCENT_BORDER_WIDTH,
    // The dismiss button of a banner uses the "inverted" colors, meant for dark banners.
    colorTextInteractiveInvertedDefault: NEUTRAL.n700,
    colorTextInteractiveInvertedHover: NEUTRAL.n950,

    colorBackgroundBackdrop: MODAL_OVERLAY,
  },
};

/** Variables consumed by the hand-written shell styles (top navigation, footer). */
const SHELL_CSS_VARIABLES: Record<string, string> = {
  '--playground-color-background-page': NEUTRAL.n50,
  '--playground-color-background-hover': NEUTRAL.n150,
  '--playground-color-background-surface': NEUTRAL.white,
  '--playground-color-background-selected': BLUE.b50,
  '--playground-color-border': NEUTRAL.n200,
  '--playground-color-border-control': NEUTRAL.n500,
  '--playground-color-text': NEUTRAL.n850,
  '--playground-color-text-interactive': NEUTRAL.n700,
  '--playground-color-text-secondary': NEUTRAL.n600,
  '--playground-color-text-heading': NEUTRAL.n950,
  '--playground-color-accent': BLUE.b500,
  '--playground-color-status-success': STATUS.success,
  '--playground-color-status-error': STATUS.error,
  '--playground-font-family': FONT_FAMILY,
};

export function applyConsoleTheme(): void {
  applyTheme({ theme: consoleTheme });
  const rootStyle = document.documentElement.style;
  for (const [name, value] of Object.entries(SHELL_CSS_VARIABLES)) {
    rootStyle.setProperty(name, value);
  }
}
