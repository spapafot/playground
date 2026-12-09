/** The Git create steps 2 to 4 share this draft. It lives in memory only: a reload loses it. */
export type GitProvider = 'github' | 'bitbucket' | 'codecommit' | 'gitlab';

export interface EnvironmentVariableRow {
  /** Keeps React keys stable while rows are added and removed. */
  id: number;
  key: string;
  value: string;
}

export interface GitDraft {
  provider: GitProvider;
  repository: string;
  branchName: string;
  isMonorepo: boolean;
  monorepoRoot: string;
  /** Empty until step 3 is saved; step 3 prefills it from the repository. */
  appName: string;
  buildCommand: string;
  outputDirectory: string;
  /** An IAM role ARN, or '' for "No service role". */
  serviceRoleArn: string;
  environmentVariables: EnvironmentVariableRow[];
}

export const DEFAULT_BUILD_COMMAND = 'npm run build';
export const DEFAULT_OUTPUT_DIRECTORY = 'dist';

let draft: GitDraft | null = null;

export function startGitDraft(provider: GitProvider): void {
  if (draft) {
    draft = { ...draft, provider };
    return;
  }
  draft = {
    provider,
    repository: '',
    branchName: '',
    isMonorepo: false,
    monorepoRoot: '',
    appName: '',
    buildCommand: DEFAULT_BUILD_COMMAND,
    outputDirectory: DEFAULT_OUTPUT_DIRECTORY,
    serviceRoleArn: '',
    environmentVariables: [],
  };
}

export function getGitDraft(): GitDraft | null {
  return draft;
}

export function updateGitDraft(changes: Partial<GitDraft>): void {
  if (draft) {
    draft = { ...draft, ...changes };
  }
}

export function clearGitDraft(): void {
  draft = null;
}

const GIT_SUFFIX = /\.git$/i;

/** "https://github.com/owner/my-site.git" -> "my-site", the default app name of step 3. */
export function repositoryName(repository: string): string {
  try {
    const segments = new URL(repository).pathname.split('/').filter(Boolean);
    return (segments[segments.length - 1] ?? '').replace(GIT_SUFFIX, '');
  } catch {
    return '';
  }
}

/** Indents every line of a block of YAML by a number of spaces. */
function indent(yaml: string, spaces: number): string {
  const padding = ' '.repeat(spaces);
  return yaml
    .split('\n')
    .map((line) => (line ? `${padding}${line}` : line))
    .join('\n');
}

/**
 * The amplify.yml of step 3: npm ci, the build command, and the output directory as the
 * artifacts. A monorepo app nests it under "applications" with its appRoot, as Amplify expects.
 */
export function buildSpecFor(
  buildCommand: string,
  outputDirectory: string,
  monorepoRoot?: string,
): string {
  const frontend = [
    'frontend:',
    '  phases:',
    '    preBuild:',
    '      commands:',
    '        - npm ci',
    '    build:',
    '      commands:',
    `        - ${buildCommand}`,
    '  artifacts:',
    `    baseDirectory: ${outputDirectory}`,
    '    files:',
    "      - '**/*'",
    '  cache:',
    '    paths:',
    "      - 'node_modules/**/*'",
  ].join('\n');
  if (!monorepoRoot) {
    return `version: 1\n${frontend}\n`;
  }
  return `version: 1\napplications:\n  - ${indent(frontend, 4).trimStart()}\n    appRoot: ${monorepoRoot}\n`;
}
