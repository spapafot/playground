// Builds the console as one npm package in release/: the compiled API (dist/), the built web app
// (web/), the license, the notices of the third-party code bundled into web/ and a package.json
// whose bin runs dist/cli.js. Nothing is published.
//
// Usage: npm run package, then npx --yes ./release/<name>-<version>.tgz
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// "playground" is taken on npm. A published name must not contain the AWS mark.
const PACKAGE_NAME = 'emulator-playground';
const PACKAGE_LICENSE = 'MIT';
const NOTICES_FILE = 'THIRD_PARTY_NOTICES.md';
const MINIMUM_NODE_VERSION = '>=24';
const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const API_DIRECTORY = path.join(REPO_ROOT, 'apps', 'api');
const WEB_DIRECTORY = path.join(REPO_ROOT, 'apps', 'web');
const RELEASE_DIRECTORY = path.join(REPO_ROOT, 'release');
const PACKAGE_DIRECTORY = path.join(RELEASE_DIRECTORY, 'package');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * The lockfile entry of `name` as npm resolves it from the package at `fromPath`: its own
 * node_modules first, then the node_modules of each enclosing package, then the root.
 */
function resolveLockEntry(lockPackages, fromPath, name) {
  let base = fromPath;
  for (;;) {
    const candidate = `${base ? `${base}/` : ''}node_modules/${name}`;
    if (lockPackages[candidate]) return candidate;
    if (!base) return null;
    const parentEnd = base.lastIndexOf('/node_modules/');
    base = parentEnd >= 0 ? base.slice(0, parentEnd) : '';
  }
}

/** The installed packages the web app can bundle: its dependencies and theirs, without dev ones. */
function webDependencyClosure(lockPackages) {
  const found = new Map();
  const pending = [['apps/web', lockPackages['apps/web']]];
  while (pending.length > 0) {
    const [fromPath, entry] = pending.pop();
    const required = Object.keys(entry.dependencies ?? {});
    const peers = Object.keys(entry.peerDependencies ?? {});
    for (const name of [...required, ...peers]) {
      const entryPath = resolveLockEntry(lockPackages, fromPath, name);
      if (!entryPath) {
        // An optional peer the app does not install is not bundled
        if (required.includes(name)) throw new Error(`${name} is not in package-lock.json.`);
        continue;
      }
      const dependency = lockPackages[entryPath];
      if (dependency.dev || found.has(entryPath)) continue;
      found.set(entryPath, { name, ...dependency });
      pending.push([entryPath, dependency]);
    }
  }
  return [...found.entries()].map(([entryPath, dependency]) => ({ entryPath, ...dependency }));
}

/** License and notice files of an installed package, in a stable order. */
function legalFiles(packageDirectory) {
  return fs
    .readdirSync(packageDirectory)
    .filter((file) => /^(licen[cs]e|notice)/i.test(file))
    .filter((file) => fs.statSync(path.join(packageDirectory, file)).isFile())
    .sort();
}

/** A code fence longer than any backtick run in the text, so the text cannot close it. */
function fenceFor(text) {
  const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  return '`'.repeat(Math.max(3, longestRun + 1));
}

function thirdPartyNotices() {
  const lockPackages = readJson(path.join(REPO_ROOT, 'package-lock.json')).packages;
  // One section per name and version, even when npm installed a copy in several places
  const unique = new Map();
  for (const dependency of webDependencyClosure(lockPackages)) {
    unique.set(`${dependency.name}@${dependency.version}`, dependency);
  }
  const dependencies = [...unique.values()].sort(
    (a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en'),
  );

  const sections = dependencies.map(({ entryPath, name, version, license }) => {
    if (!license) throw new Error(`${name}@${version} declares no license in package-lock.json.`);
    const packageDirectory = path.join(REPO_ROOT, entryPath);
    const files = legalFiles(packageDirectory);
    const texts = files.map((file) => {
      const content = fs.readFileSync(path.join(packageDirectory, file), 'utf8').trimEnd();
      const fence = fenceFor(content);
      return `${file}:\n\n${fence}text\n${content}\n${fence}`;
    });
    const body = texts.length > 0 ? texts.join('\n\n') : 'The package ships no license file.';
    return `## ${name} ${version}\n\nLicense: ${license}\n\n${body}`;
  });

  return [
    '# Third-party notices',
    'The web app in `web/` bundles code from the packages below. Each section names the package,' +
      ' its version and license, and gives the text of its license and notice files.',
    ...sections,
  ].join('\n\n');
}

// npm sets this to its own CLI script. Running that with node needs no shell, which Windows would
// otherwise need for npm.cmd, and keeps arguments with spaces intact.
const NPM_CLI = process.env.npm_execpath;
if (!NPM_CLI) {
  console.error('Run this script with "npm run package".');
  process.exit(1);
}

function runNpm(args, cwd) {
  const result = spawnSync(process.execPath, [NPM_CLI, ...args], { cwd, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`"npm ${args.join(' ')}" failed.`);
    process.exit(result.status ?? 1);
  }
}

/** The exact version npm installed, so the package runs what the tests ran. */
function installedVersion(dependency) {
  for (const modules of [
    path.join(API_DIRECTORY, 'node_modules'),
    path.join(REPO_ROOT, 'node_modules'),
  ]) {
    const manifest = path.join(modules, dependency, 'package.json');
    if (fs.existsSync(manifest)) return readJson(manifest).version;
  }
  throw new Error(`${dependency} is not installed. Run "npm install" first.`);
}

// tsc does not delete output, and older builds compiled the tests too
fs.rmSync(path.join(API_DIRECTORY, 'dist'), { recursive: true, force: true });
runNpm(['run', 'build'], REPO_ROOT);

fs.rmSync(RELEASE_DIRECTORY, { recursive: true, force: true });
fs.cpSync(path.join(API_DIRECTORY, 'dist'), path.join(PACKAGE_DIRECTORY, 'dist'), {
  recursive: true,
});
fs.cpSync(path.join(WEB_DIRECTORY, 'dist'), path.join(PACKAGE_DIRECTORY, 'web'), {
  recursive: true,
});
fs.copyFileSync(path.join(REPO_ROOT, 'LICENSE'), path.join(PACKAGE_DIRECTORY, 'LICENSE'));
fs.writeFileSync(path.join(PACKAGE_DIRECTORY, NOTICES_FILE), `${thirdPartyNotices()}\n`);

const rootManifest = readJson(path.join(REPO_ROOT, 'package.json'));
const apiManifest = readJson(path.join(API_DIRECTORY, 'package.json'));
const dependencies = Object.fromEntries(
  Object.keys(apiManifest.dependencies)
    .sort()
    .map((dependency) => [dependency, installedVersion(dependency)]),
);

const packageManifest = {
  name: PACKAGE_NAME,
  version: rootManifest.version,
  description: rootManifest.description,
  license: PACKAGE_LICENSE,
  // npm publish refuses a private package. Publishing to the npm registry is a later decision,
  // which needs only this flag flipped.
  private: true,
  type: 'module',
  bin: { [PACKAGE_NAME]: 'dist/cli.js' },
  files: ['dist', 'web', 'LICENSE', NOTICES_FILE],
  engines: { node: MINIMUM_NODE_VERSION },
  dependencies,
};
fs.writeFileSync(
  path.join(PACKAGE_DIRECTORY, 'package.json'),
  `${JSON.stringify(packageManifest, null, 2)}\n`,
);

runNpm(['pack', '--pack-destination', RELEASE_DIRECTORY], PACKAGE_DIRECTORY);

const tarball = fs.readdirSync(RELEASE_DIRECTORY).find((file) => file.endsWith('.tgz'));
console.log(`\nPackage: ${path.join(RELEASE_DIRECTORY, tarball)}`);
console.log(`Run it with: npx --yes ./release/${tarball}`);
