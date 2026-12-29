import { toolsPaths } from '../tools/tools-paths';
import type { AddableToolType } from './tool-options';

interface ToolTexts {
  label: string;
  description: string;
  create?: { text: string; href: string };
  placeholder: string;
  empty: string;
}

/** What the console calls the tools that can be added. */
export const TOOL_TEXTS: Record<AddableToolType, ToolTexts> = {
  agentcore_gateway: {
    label: 'Gateway',
    description:
      "Route tool calls through an AgentCore Gateway to apply access controls, authentication, and governance policies to your Harness's tool usage.",
    create: { text: 'Create a new Gateway', href: toolsPaths.createGateway },
    placeholder: 'Select gateway',
    empty: 'No gateways',
  },
  agentcore_browser: {
    label: 'Browser tool',
    description:
      'Give your Harness the ability to navigate and interact with web pages in real time. Useful for tasks that require live web data, form interaction, or multi-step browser automation.',
    create: { text: 'Create a new Browser tool', href: toolsPaths.createBrowser },
    placeholder: 'Select browser tool',
    empty: 'No browsers',
  },
  agentcore_code_interpreter: {
    label: 'Code interpreter tool',
    description:
      'Allow your Harness to write and execute code in a secure sandboxed environment. Useful for data analysis, computation, and tasks that require programmatic reasoning.',
    placeholder: 'Select code interpreter tool',
    empty: 'No code interpreters',
  },
};
