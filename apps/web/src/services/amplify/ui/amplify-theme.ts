import { createTheme } from '@aws-amplify/ui-react';

/** Playground's font (DESIGN.md): the console's Amazon Ember is not used. */
const PLAYGROUND_FONT_FAMILY = '"Inter Variable", Roboto, Arial, sans-serif';

/** Name of the theme; ThemeProvider scopes every token to [data-amplify-theme="amplify-console"]. */
export const AMPLIFY_THEME_NAME = 'amplify-console';

/**
 * The Amplify Hosting console's Amplify UI theme, rebuilt from the saved console pages
 * (2026-12-08): the token values that differ from Amplify UI's defaults, kept exactly as
 * captured, except the font. createTheme merges them over the defaults. The console defines them
 * in three themes (ARMApps, ARMAppCreate, AmplifyShell) that agree on every value used here.
 */
export const amplifyConsoleTheme = createTheme({
  name: AMPLIFY_THEME_NAME,
  tokens: {
    components: {
      accordion: {
        backgroundColor: 'var(--amplify-colors-background-secondary)',
        item: {
          borderColor: 'var(--amplify-colors-border-secondary)',
          borderRadius: 'var(--amplify-radii-medium)',
          content: { paddingInline: '0' },
        },
      },
      alert: {
        info: {
          backgroundColor: 'var(--amplify-colors-background-info)',
          color: 'var(--amplify-colors-primary-100)',
        },
        warning: {
          backgroundColor: 'var(--amplify-colors-background-warning)',
          color: 'var(--amplify-colors-orange-100)',
        },
      },
      badge: {
        color: 'var(--amplify-colors-primary-80)',
        fontWeight: '700',
        backgroundColor: 'var(--amplify-colors-primary-10)',
        borderRadius: 'var(--amplify-radii-small)',
        large: {
          paddingVertical: '2px 8px',
          paddingHorizontal: '2px 8px',
        },
      },
      breadcrumbs: {
        link: {
          current: {
            color: 'var(--amplify-colors-primary-80)',
            fontWeight: 'var(--amplify-font-weights-bold)',
          },
        },
      },
      button: {
        backgroundColor: 'var(--amplify-colors-button-secondary-background-default)',
        borderColor: 'var(--amplify-colors-button-secondary-border-default)',
        color: 'var(--amplify-colors-button-secondary-font-default)',
        _hover: {
          color: 'var(--amplify-colors-button-secondary-font-hover)',
          backgroundColor: 'var(--amplify-colors-button-secondary-background-hover)',
          borderColor: 'var(--amplify-colors-button-secondary-border-hover)',
        },
        _focus: {
          color: 'var(--amplify-colors-button-secondary-font-focus)',
          borderColor: 'var(--amplify-colors-button-secondary-border-focus)',
        },
        _active: {
          color: 'var(--amplify-colors-button-secondary-font-active)',
          backgroundColor: 'var(--amplify-colors-button-secondary-background-active)',
          borderColor: 'var(--amplify-colors-button-secondary-border-active)',
        },
        _disabled: {
          backgroundColor: 'var(--amplify-colors-button-disabled-background)',
        },
        destructive: {
          _hover: { backgroundColor: 'var(--amplify-colors-red-80)' },
          _focus: {
            backgroundColor: 'var(--amplify-colors-red-80)',
            boxShadow: 'var(--amplify-components-fieldcontrol-error-focus-box-shadow)',
          },
          _active: { backgroundColor: 'var(--amplify-colors-red-100)' },
        },
        outlined: {
          error: {
            borderColor: 'var(--amplify-colors-button-error-border-default)',
            color: 'var(--amplify-colors-button-error-font-default)',
            _hover: {
              backgroundColor: 'var(--amplify-colors-button-error-background-hover)',
              borderColor: 'var(--amplify-colors-button-error-border-hover)',
              color: 'var(--amplify-colors-button-error-font-hover)',
            },
            _focus: {
              backgroundColor: 'var(--amplify-colors-button-error-background-focus)',
              borderColor: 'var(--amplify-colors-button-error-border-focus)',
              boxShadow: 'var(--amplify-components-fieldcontrol-error-focus-box-shadow)',
              color: 'var(--amplify-colors-button-error-font-focus)',
            },
            _active: {
              backgroundColor: 'var(--amplify-colors-button-error-background-active)',
              borderColor: 'var(--amplify-colors-button-error-border-active)',
              color: 'var(--amplify-colors-button-error-font-active)',
            },
          },
        },
        primary: {
          borderWidth: '0',
          backgroundColor: 'var(--amplify-colors-button-primary-background-default)',
          color: 'var(--amplify-colors-button-primary-font-default)',
          _hover: {
            backgroundColor: 'var(--amplify-colors-button-primary-background-hover)',
            color: 'var(--amplify-colors-button-primary-font-hover)',
          },
          _focus: {
            backgroundColor: 'var(--amplify-colors-button-primary-background-focus)',
            color: 'var(--amplify-colors-button-primary-font-focus)',
          },
          _active: {
            backgroundColor: 'var(--amplify-colors-button-primary-background-active)',
            color: 'var(--amplify-colors-button-primary-font-active)',
          },
        },
        link: {
          backgroundColor: 'var(--amplify-colors-overlay-0)',
          borderWidth: '0',
          color: 'var(--amplify-colors-button-link-font-default)',
          _hover: {
            backgroundColor: 'var(--amplify-colors-button-link-background-hover)',
            color: 'var(--amplify-colors-button-link-font-hover)',
          },
          _focus: {
            borderColor: 'var(--amplify-colors-button-link-border-focus)',
            backgroundColor: 'var(--amplify-colors-button-link-background-focus)',
            color: 'var(--amplify-colors-button-link-font-focus)',
          },
          _active: {
            backgroundColor: 'var(--amplify-colors-button-link-background-active)',
            color: 'var(--amplify-colors-button-link-font-active)',
          },
        },
      },
      card: {
        borderRadius: 'var(--amplify-radii-medium)',
        boxShadow: 'var(--amplify-shadows-small)',
        // The console's theme leaves the elevated border width and shadow undefined, so its cards
        // get the browser's medium (3px) border and no shadow; its pages round them with radii-small.
        elevated: {
          borderColor: 'var(--amplify-colors-border-tertiary)',
          borderWidth: 'var(--amplify-border-widths-large)',
          borderRadius: 'var(--amplify-radii-small)',
          boxShadow: 'none',
        },
        outlined: {
          borderRadius: 'var(--amplify-radii-medium)',
          borderColor: 'var(--amplify-colors-border-tertiary)',
          boxShadow: 'var(--amplify-components-card-box-shadow)',
        },
      },
      checkbox: {
        button: {
          before: { borderColor: 'var(--amplify-colors-secondary-60)' },
        },
      },
      divider: {
        borderColor: 'var(--amplify-colors-secondary-30)',
      },
      field: {
        gap: 'var(--amplify-space-xxxs)',
        label: {
          color: 'var(--amplify-colors-secondary-100)',
        },
      },
      fieldcontrol: {
        borderWidth: '.11rem',
        paddingBlockStart: '.406rem',
        paddingBlockEnd: '.406rem',
        paddingInlineStart: '1rem',
        paddingInlineEnd: '1rem',
        _focus: {
          borderColor: 'var(--amplify-colors-primary-80)',
          boxShadow: 'none',
        },
        _error: {
          borderColor: 'var(--amplify-colors-red-60)',
          _focus: { boxShadow: 'none' },
        },
      },
      fieldmessages: {
        error: { color: 'var(--amplify-colors-red-60)' },
      },
      heading: {
        1: {
          fontWeight: 'bold',
        },
        2: {
          fontSize: '2.5rem',
          fontWeight: 'bold',
        },
        3: {
          fontWeight: 'bold',
        },
        4: {
          fontSize: '1.5rem',
          fontWeight: 'bold',
        },
        6: {
          fontSize: '1rem',
        },
      },
      pagination: {
        current: { backgroundColor: 'var(--amplify-colors-secondary-70)' },
        itemShared: {
          height: 'var(--amplify-font-sizes-xxl)',
          minWidth: 'var(--amplify-font-sizes-xxl)',
        },
      },
      radio: {
        button: {
          padding: 'var(--amplify-border-widths-large)',
          _checked: { color: 'var(--amplify-colors-font-primary)' },
        },
      },
      radiogroup: {
        radio: {
          _checked: { color: 'var(--amplify-components-radio-button-checked-color)' },
        },
      },
      switchfield: {
        thumb: { borderColor: 'var(--amplify-colors-border-primary)' },
        track: { padding: 'var(--amplify-border-widths-large)' },
      },
      tabs: {
        borderColor: 'var(--amplify-colors-border-secondary)',
        borderWidth: 'var(--amplify-border-widths-small)',
        item: {
          borderColor: 'transparent',
          borderWidth: 'var(--amplify-border-widths-large)',
          color: 'var(--amplify-colors-font-tertiary)',
        },
      },
      text: {
        secondary: {
          color: 'var(--amplify-colors-secondary-60)',
        },
        error: { color: 'var(--amplify-colors-font-error)' },
      },
      togglebutton: {
        _active: { backgroundColor: 'var(--amplify-colors-secondary-30)' },
        _disabled: { backgroundColor: 'var(--amplify-colors-background-secondary)' },
        _pressed: {
          backgroundColor: 'var(--amplify-colors-secondary-30)',
          borderColor: 'var(--amplify-colors-secondary-100)',
        },
      },
    },
    colors: {
      blue: {
        10: 'hsla(207,73%,97%,1)',
        80: 'hsla(209,92%,43%,1)',
        90: 'hsla(209,91%,34%,1)',
      },
      green: {
        20: 'hsla(124,45%,86%,1)',
        80: 'hsla(124,95%,25%,1)',
        90: 'hsla(124,94%,20%,1)',
        100: 'hsla(123,92%,15%,1)',
      },
      orange: {
        10: 'hsla(36,100%,97%,1)',
        20: 'hsla(36,100%,88%,1)',
        40: 'hsla(36,100%,69%,1)',
        90: 'hsla(23,94%,32%,1)',
        100: 'hsla(23,93%,23%,1)',
      },
      red: {
        10: 'hsla(0,100%,98%,1)',
        20: 'hsla(0,76%,92%,1)',
        40: 'hsla(0,76%,77%,1)',
        60: 'hsla(0,73%,57%,1)',
        80: 'hsla(0,81%,35%,1)',
        90: 'hsla(0,80%,30%,1)',
        100: 'hsla(0,80%,24%,1)',
      },
      teal: {
        10: 'hsla(175,44%,96%,1)',
        20: 'hsla(175,54%,86%,1)',
        40: 'hsla(175,57%,70%,1)',
        60: 'hsla(176,68%,41%,1)',
        80: 'hsla(181,67%,29%,1)',
        90: 'hsla(181,67%,24%,1)',
        100: 'hsla(181,67%,18%,1)',
      },
      purple: {
        10: 'hsla(252,100%,97%,1)',
        20: 'hsla(251,100%,94%,1)',
        30: 'hsla(252,100%,90%,1)',
        40: 'hsla(252,100%,84%,1)',
        60: 'hsla(256,60%,69%,1)',
        80: 'hsla(259,48%,54%,1)',
        90: 'hsla(259,42%,40%,1)',
        100: 'hsla(256,42%,25%,1)',
      },
      neutral: {
        10: 'hsla(0,0%,98%,1)',
        20: 'hsla(0,0%,96%,1)',
        40: 'hsla(213,16%,66%,1)',
        60: 'hsla(213,12%,43%,1)',
        80: 'hsla(213,28%,19%,1)',
        90: 'hsla(212,38%,11%,1)',
        100: '#FFFFFF',
      },
      primary: {
        10: 'var(--amplify-colors-purple-10)',
        20: 'var(--amplify-colors-purple-20)',
        30: 'var(--amplify-colors-purple-30)',
        40: 'var(--amplify-colors-purple-40)',
        60: 'var(--amplify-colors-purple-60)',
        80: 'var(--amplify-colors-purple-80)',
        90: 'var(--amplify-colors-purple-90)',
        100: 'var(--amplify-colors-purple-100)',
      },
      secondary: {
        10: 'var(--amplify-colors-grey-10)',
        20: 'var(--amplify-colors-grey-20)',
        30: 'var(--amplify-colors-grey-30)',
        40: 'var(--amplify-colors-grey-40)',
        50: 'var(--amplify-colors-grey-50)',
        60: 'var(--amplify-colors-grey-60)',
        70: 'var(--amplify-colors-grey-70)',
        100: 'var(--amplify-colors-grey-100)',
      },
      font: {
        primary: 'var(--amplify-colors-secondary-100)',
        secondary: 'var(--amplify-colors-secondary-70)',
        tertiary: 'var(--amplify-colors-secondary-60)',
        error: 'var(--amplify-colors-red-100)',
        info: 'var(--amplify-colors-primary-100)',
        success: 'var(--amplify-colors-green-100)',
        warning: 'var(--amplify-colors-orange-100)',
      },
      background: {
        primary: 'var(--amplify-colors-secondary-10)',
        secondary: 'var(--amplify-colors-secondary-20)',
        tertiary: 'var(--amplify-colors-secondary-30)',
        info: 'var(--amplify-colors-primary-10)',
        warning: 'var(--amplify-colors-orange-10)',
      },
      border: {
        primary: 'var(--amplify-colors-secondary-50)',
        secondary: 'var(--amplify-colors-secondary-40)',
        tertiary: 'var(--amplify-colors-secondary-30)',
        focus: 'var(--amplify-colors-secondary-100)',
        error: 'var(--amplify-colors-red-20)',
        info: 'var(--amplify-colors-primary-20)',
      },
      shadow: {
        tertiary: 'hsla(210,50%,10%,0.05)',
      },
      overlay: {
        0: 'hsla(0,0%,0%,0)',
        5: 'hsla(0,0%,0%,0.05)',
        10: 'hsla(0,0%,0%,0.1)',
        secondary: {
          5: 'hsla(221,100%,4%,0.05)',
          10: 'hsla(221,100%,4%,0.1)',
        },
        red: {
          5: 'hsla(0,80%,14%,0.05)',
          10: 'hsla(0,80%,14%,0.1)',
        },
      },
      white: 'hsl(0,0%,100%)',
      grey: {
        10: 'hsla(0,0%,98%,1)',
        20: 'hsla(0,0%,96%,1)',
        30: 'hsla(216,12%,90%,1)',
        40: 'hsla(213,16%,66%,1)',
        50: 'hsla(213,12%,54%,1)',
        60: 'hsla(213,12%,43%,1)',
        70: 'hsla(213,17%,31%,1)',
        100: 'hsla(221,100%,4%,1)',
      },
      button: {
        disabled: {
          background: 'var(--amplify-colors-secondary-30)',
          font: 'var(--amplify-colors-secondary-60)',
        },
        error: {
          background: {
            default: 'var(--amplify-colors-overlay-0)',
            hover: 'var(--amplify-colors-overlay-red-5)',
            focus: 'var(--amplify-colors-overlay-red-5)',
            active: 'var(--amplify-colors-overlay-red-10)',
          },
          border: {
            default: 'var(--amplify-colors-red-40)',
            hover: 'var(--amplify-colors-red-100)',
            focus: 'var(--amplify-colors-red-100)',
            active: 'var(--amplify-colors-red-100)',
          },
          font: {
            default: 'var(--amplify-colors-red-100)',
            hover: 'var(--amplify-colors-red-100)',
            focus: 'var(--amplify-colors-red-100)',
            active: 'var(--amplify-colors-red-100)',
          },
        },
        primary: {
          background: {
            default: 'var(--amplify-colors-primary-80)',
            hover: 'var(--amplify-colors-primary-90)',
            focus: 'var(--amplify-colors-primary-90)',
            active: 'var(--amplify-colors-primary-100)',
          },
          font: {
            default: 'var(--amplify-colors-neutral-100)',
            hover: 'var(--amplify-colors-neutral-100)',
            focus: 'var(--amplify-colors-neutral-100)',
            active: 'var(--amplify-colors-primary-20)',
          },
        },
        secondary: {
          background: {
            default: 'var(--amplify-colors-neutral-100)',
            hover: 'var(--amplify-colors-secondary-20)',
            active: 'var(--amplify-colors-secondary-30)',
          },
          border: {
            default: 'var(--amplify-colors-secondary-50)',
            hover: 'var(--amplify-colors-secondary-100)',
            focus: 'var(--amplify-colors-secondary-100)',
            active: 'var(--amplify-colors-secondary-100)',
          },
          font: {
            default: 'var(--amplify-colors-secondary-100)',
            hover: 'var(--amplify-colors-secondary-100)',
            focus: 'var(--amplify-colors-secondary-100)',
            active: 'var(--amplify-colors-secondary-100)',
          },
        },
        link: {
          background: {
            hover: 'var(--amplify-colors-primary-10)',
            focus: 'var(--amplify-colors-primary-10)',
            active: 'var(--amplify-colors-primary-20)',
          },
          border: {
            focus: 'var(--amplify-colors-primary-90)',
          },
          font: {
            default: 'var(--amplify-colors-primary-80)',
            hover: 'var(--amplify-colors-primary-90)',
            focus: 'var(--amplify-colors-primary-90)',
            active: 'var(--amplify-colors-primary-100)',
          },
        },
      },
    },
    fonts: {
      default: {
        variable: PLAYGROUND_FONT_FAMILY,
        static: PLAYGROUND_FONT_FAMILY,
      },
    },
    fontSizes: {
      xs: '.625rem',
      small: '.75rem',
      medium: '.875rem',
      large: '1rem',
      xl: '1.25rem',
      xxl: '1.5rem',
      xxxl: '2rem',
    },
    radii: {
      small: '.5rem',
      medium: '.75rem',
    },
    shadows: {
      small: '0 4px 10px var(--amplify-colors-overlay-secondary-5)',
      medium: '0 12px 30px var(--amplify-colors-overlay-secondary-10)',
    },
    space: {
      xxxs: '.125rem',
      xxs: '.25rem',
    },
  },
});
