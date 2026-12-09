import { ThemeProvider } from '@aws-amplify/ui-react';
import { createContext, useContext, type ReactNode } from 'react';

import './amplify-styles';
import { amplifyConsoleTheme } from './amplify-theme';
import { ToastRegion } from './Toast';

const InsideAmplifyRootContext = createContext(false);

/**
 * The root of every Amplify page: the console theme (tokens scoped to the theme wrapper, light
 * mode), the kit's stylesheets and the toast. AmplifyLayout and AmplifyCreateLayout include it;
 * a nested AmplifyRoot renders only its children, so the toast never shows twice.
 */
export function AmplifyRoot({ children }: { children: ReactNode }) {
  const isNested = useContext(InsideAmplifyRootContext);
  if (isNested) {
    return children;
  }
  return (
    <InsideAmplifyRootContext.Provider value>
      <ThemeProvider theme={amplifyConsoleTheme} colorMode="light">
        {children}
        <ToastRegion />
      </ThemeProvider>
    </InsideAmplifyRootContext.Provider>
  );
}
