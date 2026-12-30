import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// A second checkout (a git worktree) runs its own dev servers beside the main ones, so both
// ports can be moved: WEB_PORT for this server and API_PORT, the variable the API reads too.
const DEV_SERVER_PORT = Number(process.env.WEB_PORT ?? 5173);
const API_ORIGIN = `http://127.0.0.1:${process.env.API_PORT ?? 8787}`;
/** Form tests type into a fully rendered app, which is slow in jsdom. */
const TEST_TIMEOUT_MS = 40000;
/**
 * Cloudscape components first imported by lazy pages. Listing them up front lets Vite bundle
 * them at startup; otherwise the first import makes a running dev server answer 504 "Outdated
 * Optimize Dep" for every page until it restarts.
 */
const PREBUNDLED_CLOUDSCAPE_COMPONENTS = [
  'i18n',
  'i18n/messages/all.en',
  'line-chart',
  'mixed-line-bar-chart',
  'segmented-control',
  'file-input',
  'cards',
  'tree-view',
  'token-group',
  'property-filter',
  'tiles',
  'expandable-section',
  'drawer',
  'divider',
  'error-boundary',
  'key-value-pairs',
  'wizard',
  'toggle',
  'radio-group',
  'attribute-editor',
  'autosuggest',
  'multiselect',
  'textarea',
  'file-upload',
  'popover',
  'progress-bar',
  'column-layout',
  'badge',
  // Bedrock and AgentCore (playground, overview and chat panels)
  'prompt-input',
  'slider',
  'text-content',
  'button-group',
  'steps',
  'tooltip',
  'live-region',
  // Pages with panes side by side
  'panel-layout',
  // RDS (point-in-time restore, events time range, Database Insights DB load)
  'date-picker',
  'time-input',
  'date-range-picker',
  'area-chart',
  // CloudWatch (dashboard pie widgets)
  'pie-chart',
  // VPC (resource map nodes)
  'toggle-button',
  // WAF (side panels: cards that lead to other panels, sortable list of rules)
  'action-card',
  'list',
].map((name) => `@cloudscape-design/components/${name}`);
/**
 * The Amplify pages' own libraries (DESIGN.md "Amplify pages"), prebundled for the same reason.
 * They load only in Amplify's lazy chunks.
 */
const PREBUNDLED_AMPLIFY_LIBRARIES = [
  '@aws-amplify/ui-react',
  '@uiw/react-codemirror',
  '@uiw/codemirror-theme-vscode',
  '@codemirror/lang-json',
  '@codemirror/lang-yaml',
  '@codemirror/lint',
];

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: [...PREBUNDLED_CLOUDSCAPE_COMPONENTS, ...PREBUNDLED_AMPLIFY_LIBRARIES],
  },
  server: {
    port: DEV_SERVER_PORT,
    strictPort: true,
    proxy: {
      // Trailing slash: a bare '/api' prefix would also capture page routes such as /apigateway/apis
      '/api/': { target: API_ORIGIN, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
    testTimeout: TEST_TIMEOUT_MS,
    // One worker per CPU core, the default, slows down everything else on the computer
    maxWorkers: 4,
  },
});
