import type { FileChange } from '../code/code-archive.js';

/**
 * Runtimes the emulator runs (Node.js on QuickJS, Python on RustPython), checked on
 * 2026-11-14. It accepts other identifiers too, but invoking them fails with
 * InvalidRuntimeException, so they are refused here.
 */
export const SUPPORTED_RUNTIMES = [
  'nodejs26.x',
  'nodejs24.x',
  'nodejs22.x',
  'nodejs20.x',
  'nodejs18.x',
  'python3.15',
  'python3.14',
  'python3.13',
  'python3.12',
  'python3.11',
  'python3.10',
  'python3.9',
] as const;

export type SupportedRuntime = (typeof SUPPORTED_RUNTIMES)[number];

export interface StarterCode {
  handler: string;
  files: FileChange[];
}

// The console's "Author from scratch" hello-world templates
const NODE_STARTER: StarterCode = {
  handler: 'index.handler',
  files: [
    {
      path: 'index.mjs',
      content: [
        'export const handler = async (event) => {',
        '  // TODO implement',
        '  const response = {',
        '    statusCode: 200,',
        "    body: JSON.stringify('Hello from Lambda!'),",
        '  };',
        '  return response;',
        '};',
        '',
      ].join('\n'),
    },
  ],
};

const PYTHON_STARTER: StarterCode = {
  handler: 'lambda_function.lambda_handler',
  files: [
    {
      path: 'lambda_function.py',
      content: [
        'import json',
        '',
        'def lambda_handler(event, context):',
        '    # TODO implement',
        '    return {',
        "        'statusCode': 200,",
        "        'body': json.dumps('Hello from Lambda!')",
        '    }',
        '',
      ].join('\n'),
    },
  ],
};

export function isPythonRuntime(runtime: string): boolean {
  return runtime.startsWith('python');
}

export function starterCodeFor(runtime: SupportedRuntime): StarterCode {
  return isPythonRuntime(runtime) ? PYTHON_STARTER : NODE_STARTER;
}
