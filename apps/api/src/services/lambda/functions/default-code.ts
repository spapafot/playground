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

export const NODE_HANDLER = 'index.handler';
export const PYTHON_HANDLER = 'lambda_function.lambda_handler';

// The console's "Author from scratch" hello-world templates
const NODE_STARTER: StarterCode = {
  handler: NODE_HANDLER,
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
  handler: PYTHON_HANDLER,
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

/** Durable functions: the SDK wraps the handler and records the result of each step. */
export const DURABLE_STARTER: StarterCode = {
  handler: PYTHON_HANDLER,
  files: [
    {
      path: 'lambda_function.py',
      content: [
        'import json',
        '',
        'from aws_durable_execution_sdk_python import DurableContext, durable_execution, durable_step',
        'from aws_durable_execution_sdk_python.config import Duration',
        '',
        '@durable_step',
        'def create_message(step_context, name):',
        "    return f'Hello from Durable Lambda, {name}!'",
        '',
        '@durable_execution',
        'def lambda_handler(event, context: DurableContext):',
        '    # The result of a step is saved, so a resumed execution does not run it again',
        "    message = context.step(create_message(event.get('name', 'world')))",
        '    context.wait(Duration.from_seconds(1))',
        "    return {'statusCode': 200, 'body': json.dumps(message)}",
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
