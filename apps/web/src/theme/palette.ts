/** Colors measured from the reference console captures. */
export const NEUTRAL = {
  white: '#ffffff',
  n25: '#fcfcfc',
  n50: '#f9f9f9',
  n75: '#f8f8f7',
  n100: '#f3f3f1',
  n150: '#eeedeb',
  n200: '#e3e1de',
  n300: '#cbc9c3',
  n400: '#bab7b0',
  n500: '#949088',
  n600: '#6f6b63',
  n700: '#4c4942',
  n750: '#3e3b35',
  n800: '#262420',
  n850: '#201e1b',
  n900: '#1b1a17',
  n950: '#161512',
} as const;

export const BLUE = {
  b50: '#f5f7ff',
  b100: '#dbe4ff',
  b400: '#5c7fff',
  b500: '#295eff',
  b600: '#003efa',
  b700: '#0033cc',
  b900: '#001a99',
} as const;

export const STATUS = {
  error: '#db0000',
  /** Not in the captures; Cloudscape's own lightest error tint. */
  errorBackground: '#fff5f5',
  success: '#00802f',
  successBackground: '#effff1',
  warning: '#855900',
  warningBackground: '#fffde5',
  info: BLUE.b500,
  infoBackground: '#eaeffc',
} as const;
