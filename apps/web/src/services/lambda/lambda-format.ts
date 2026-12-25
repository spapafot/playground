import type { SelectProps } from '@cloudscape-design/components/select';

import type { EditorLanguage } from '../../components/JsonEditor';
import { EMPTY_VALUE } from '../../config';

export const LATEST_VERSION = '$LATEST';
export const DEFAULT_RUNTIME = 'nodejs26.x';
export const MAX_FUNCTION_NAME_LENGTH = 64;
export const FUNCTION_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const SECONDS_PER_MINUTE = 60;
const ARN_NAME_INDEX = 6;
const ROLE_ARN_RESOURCE_INDEX = 5;

/**
 * The runtimes the emulator runs (Node.js on QuickJS, Python on RustPython), newest first as
 * in the console's list. Older ones it also runs are still labelled by runtimeLabel.
 */
export const RUNTIME_OPTIONS: SelectProps.OptionGroup[] = [
  {
    label: 'Latest supported',
    options: [
      { value: 'nodejs26.x', label: 'Node.js 26.x' },
      { value: 'python3.15', label: 'Python 3.15' },
    ],
  },
  {
    label: 'Other supported',
    options: [
      { value: 'nodejs24.x', label: 'Node.js 24.x' },
      { value: 'nodejs22.x', label: 'Node.js 22.x' },
      { value: 'nodejs20.x', label: 'Node.js 20.x' },
      { value: 'python3.14', label: 'Python 3.14' },
      { value: 'python3.13', label: 'Python 3.13' },
      { value: 'python3.12', label: 'Python 3.12' },
      { value: 'python3.11', label: 'Python 3.11' },
      { value: 'python3.10', label: 'Python 3.10' },
    ],
  },
];

const NODE_RUNTIME_PATTERN = /^nodejs(\d+(?:\.x)?)$/;
const PYTHON_RUNTIME_PATTERN = /^python(\d+\.\d+)$/;

/** "nodejs22.x" -> "Node.js 22.x", "python3.13" -> "Python 3.13", null -> "-". */
export function runtimeLabel(runtime: string | null | undefined): string {
  if (!runtime) return EMPTY_VALUE;
  const node = NODE_RUNTIME_PATTERN.exec(runtime);
  if (node) return `Node.js ${node[1]}`;
  const python = PYTHON_RUNTIME_PATTERN.exec(runtime);
  if (python) return `Python ${python[1]}`;
  return runtime;
}

export function isPythonRuntime(runtime: string | null | undefined): boolean {
  return runtime?.startsWith('python') ?? false;
}

/** The emulator mounts EFS access points only. */
export function isS3FilesAccessPoint(arn: string | undefined): boolean {
  return arn?.split(':')[2] === 's3files';
}

const SNAPSTART_MIN_PYTHON_MINOR = 12;

/** SnapStart caches initialized Python 3.12 and later; Node.js has no support for it. */
export function supportsSnapStart(runtime: string | null | undefined): boolean {
  const minor = /^python3\.(\d+)$/.exec(runtime ?? '')?.[1];
  return minor !== undefined && Number(minor) >= SNAPSTART_MIN_PYTHON_MINOR;
}

const LANGUAGE_BY_EXTENSION: Record<string, EditorLanguage> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'javascript',
  py: 'python',
  json: 'json',
};

/** The code editor mode for a file in the deployment package. */
export function editorLanguageFor(path: string): EditorLanguage {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return LANGUAGE_BY_EXTENSION[extension] ?? 'text';
}

/** Like the console: "3 sec", "5 mins", "1 min 30 sec". */
export function formatTimeout(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  if (minutes === 0) return `${seconds} sec`;
  const minuteText = `${minutes} ${minutes === 1 ? 'min' : 'mins'}`;
  return seconds === 0 ? minuteText : `${minuteText} ${seconds} sec`;
}

export function formatMegabytes(value: number | null | undefined): string {
  return value === null || value === undefined ? EMPTY_VALUE : `${value} MB`;
}

export function formatMilliseconds(value: number | null | undefined): string {
  return value === null || value === undefined ? EMPTY_VALUE : `${value} ms`;
}

export function formatArchitecture(architectures: string[]): string {
  return architectures.length > 0 ? architectures.join(', ') : 'x86_64';
}

const BYTES_PER_KILOBYTE = 1024;
const BYTES_PER_MEGABYTE = BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;

/** "263 bytes", "2.4 kB", "38.2 MB", as the console's Package size. */
export function formatPackageSize(bytes: number): string {
  if (bytes === 1) return '1 byte';
  if (bytes < BYTES_PER_KILOBYTE) return `${bytes} bytes`;
  if (bytes < BYTES_PER_MEGABYTE) return `${(bytes / BYTES_PER_KILOBYTE).toFixed(1)} kB`;
  return `${(bytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
}

const relativeTimeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'always' });
interface RelativeUnit {
  unit: Intl.RelativeTimeFormatUnit;
  seconds: number;
}
const SECOND_UNIT: RelativeUnit = { unit: 'second', seconds: 1 };
const RELATIVE_UNITS: RelativeUnit[] = [
  { unit: 'year', seconds: 31_536_000 },
  { unit: 'month', seconds: 2_592_000 },
  { unit: 'week', seconds: 604_800 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
  SECOND_UNIT,
];
const MILLISECONDS_PER_SECOND = 1000;

/** "3 minutes ago", "1 week ago", like the console's Last modified column. */
export function formatRelativeTime(isoDate: string | null | undefined, now = Date.now()): string {
  if (!isoDate) return EMPTY_VALUE;
  const time = new Date(isoDate).getTime();
  if (Number.isNaN(time)) return EMPTY_VALUE;
  const elapsedSeconds = Math.round((now - time) / MILLISECONDS_PER_SECOND);
  const absoluteSeconds = Math.abs(elapsedSeconds);
  const { unit, seconds } =
    RELATIVE_UNITS.find((candidate) => absoluteSeconds >= candidate.seconds) ?? SECOND_UNIT;
  return relativeTimeFormatter.format(-Math.round(elapsedSeconds / seconds), unit);
}

/** The name at the end of a function, version or alias ARN. */
export function functionNameFromArn(arn: string): string {
  return arn.split(':')[ARN_NAME_INDEX] ?? arn;
}

/** "arn:aws:iam::<account>:role/service-role/my-role" -> "my-role". */
export function roleNameFromArn(roleArn: string): string {
  const resource = roleArn.split(':')[ROLE_ARN_RESOURCE_INDEX] ?? '';
  return resource.split('/').pop() ?? roleArn;
}

/** "arn:aws:sqs:<region>:<account>:my-queue" -> "my-queue". */
export function queueNameFromArn(queueArn: string): string {
  return queueArn.split(':').pop() ?? queueArn;
}

/** The console's "Hello World" test event template. */
export const DEFAULT_TEST_EVENT = JSON.stringify(
  { key1: 'value1', key2: 'value2', key3: 'value3' },
  null,
  2,
);

/** Pretty-prints JSON text, or returns it unchanged when it does not parse. */
export function formatJsonText(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
