// Rebuilds the summary table in docs/service-coverage.md from the files in docs/service-coverage/,
// so the counts always match the rows. Usage:
//   npm run coverage              write the table
//   npm run coverage -- --check   only report whether the table is current (exit code 1 if not)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';

const DOCS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs');
const INDEX_FILE = path.join(DOCS_DIR, 'service-coverage.md');
const SERVICE_DIR = path.join(DOCS_DIR, 'service-coverage');
const START_MARKER = '<!-- coverage:start -->';
const END_MARKER = '<!-- coverage:end -->';
const NOT_IMPLEMENTED = 'Stub (501)';
const COLUMNS = ['Built', 'Partial', 'Missing', 'Not supported', 'Out of scope'];
// "Not supported" is also written out for areas the emulator accepts but never acts on, which
// are not stubs
const STATUSES = ['Built', 'Partial', 'Missing', 'Not supported', 'Out of scope'];
const EMULATOR_VALUES = ['Works', 'Partial', NOT_IMPLEMENTED, 'Unverified', '-'];

// Services in the order they are listed; a new service file has to be added here
const SERVICES = [
  'shell',
  's3',
  'sqs',
  'dynamodb',
  'sns',
  'eventbridge',
  'kinesis',
  'firehose',
  'iam',
  'cloudwatch',
  'lambda',
  'apigateway',
  'ec2',
  'vpc',
  'route53',
  'cloudfront',
  'ecs',
  'ecr',
  'cognito',
  'acm',
  'waf',
  'kms',
  'secretsmanager',
  'rds',
  'lightsail',
  'amplify',
  'bedrock',
  'agentcore',
  'ssm',
  'stepfunctions',
  'cloudformation',
];

function splitRow(line) {
  // A "|" inside a cell is written as "\|"
  return line
    .split(/(?<!\\)\|/)
    .slice(1, -1)
    .map((cell) => cell.trim());
}

function summarize(service) {
  const lines = readFileSync(path.join(SERVICE_DIR, `${service}.md`), 'utf8').split(/\r?\n/);
  const counts = Object.fromEntries(COLUMNS.map((column) => [column, 0]));
  for (const line of lines) {
    if (!line.startsWith('|') || line.startsWith('| Console area') || /^\|[\s:|-]+$/.test(line)) {
      continue;
    }
    const [area, , status, emulator] = splitRow(line);
    if (!STATUSES.includes(status) || !EMULATOR_VALUES.includes(emulator)) {
      throw new Error(`${service}.md: unknown status "${status}" / "${emulator}" in "${area}"`);
    }
    // A missing area the emulator does not implement cannot be built, so it is counted apart
    const isBlocked = status === 'Missing' && emulator === NOT_IMPLEMENTED;
    counts[isBlocked ? 'Not supported' : status] += 1;
  }
  return { title: lines[0].replace(/^# /, ''), counts };
}

function buildTable() {
  const files = readdirSync(SERVICE_DIR).map((file) => file.replace(/\.md$/, ''));
  const unlisted = files.filter((file) => !SERVICES.includes(file));
  if (unlisted.length > 0) throw new Error(`Add to SERVICES: ${unlisted.join(', ')}`);

  const rows = SERVICES.map((service) => {
    const { title, counts } = summarize(service);
    const cells = COLUMNS.map((column) => counts[column]);
    return `| [${title}](service-coverage/${service}.md) | ${cells.join(' | ')} |`;
  });
  return [
    `| Service | ${COLUMNS.join(' | ')} |`,
    `|${' --- |'.repeat(COLUMNS.length + 1)}`,
    ...rows,
  ].join('\n');
}

const current = readFileSync(INDEX_FILE, 'utf8');
const start = current.indexOf(START_MARKER);
const end = current.indexOf(END_MARKER);
if (start === -1 || end === -1) throw new Error(`${INDEX_FILE} has no coverage markers`);

const updated = `${current.slice(0, start)}${START_MARKER}\n\n${buildTable()}\n\n${current.slice(end)}`;
const options = await prettier.resolveConfig(INDEX_FILE);
const formatted = await prettier.format(updated, { ...options, filepath: INDEX_FILE });

if (process.argv.includes('--check')) {
  if (formatted !== current) {
    console.error('docs/service-coverage.md is out of date. Run "npm run coverage".');
    process.exit(1);
  }
  console.log('docs/service-coverage.md is current.');
} else {
  writeFileSync(INDEX_FILE, formatted);
  console.log(`Updated ${path.relative(process.cwd(), INDEX_FILE)}.`);
}
