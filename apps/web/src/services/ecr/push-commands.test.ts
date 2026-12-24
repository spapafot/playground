import { describe, expect, it } from 'vitest';

import type { RegistryInfo } from './ecr-types';
import { archiveFileName, buildPushCommands } from './push-commands';

const REGISTRY: RegistryInfo = {
  host: '127.0.0.1:9297',
  endpoint: 'https://127.0.0.1:9297',
  region: 'us-east-1',
  configFile: 'C:/My Repo/.emulator/9297/config',
  credentialsFile: 'C:/My Repo/.emulator/9297/emulator_credentials',
  caFile: 'C:/My Repo/.emulator/9297/ca.pem',
};

function commandsFor(platform: 'unix' | 'windows', repositoryName = 'team/app') {
  const steps = buildPushCommands({
    registry: REGISTRY,
    repositoryName,
    apiOrigin: 'http://localhost:5173',
    platform,
  });
  return Object.fromEntries(steps.map((step) => [step.id, step.command]));
}

describe('buildPushCommands', () => {
  it('should log in with the emulator credentials and CA for one command in bash', () => {
    // Act
    const { login } = commandsFor('unix');

    // Assert
    expect(login).toBe(
      "AWS_CONFIG_FILE='C:/My Repo/.emulator/9297/config' " +
        "AWS_SHARED_CREDENTIALS_FILE='C:/My Repo/.emulator/9297/emulator_credentials' " +
        'aws ecr get-login-password --region us-east-1 --endpoint-url https://127.0.0.1:9297 ' +
        "--ca-bundle 'C:/My Repo/.emulator/9297/ca.pem' " +
        '| docker login --username AWS --password-stdin 127.0.0.1:9297',
    );
  });

  it('should log in through cmd in PowerShell, whose own pipe can add a byte order mark', () => {
    // Act
    const { login } = commandsFor('windows');

    // Assert
    expect(login).toBe(
      'cmd /c \'set "AWS_CONFIG_FILE=C:/My Repo/.emulator/9297/config" && ' +
        'set "AWS_SHARED_CREDENTIALS_FILE=C:/My Repo/.emulator/9297/emulator_credentials" && ' +
        'aws ecr get-login-password --region us-east-1 --endpoint-url https://127.0.0.1:9297 ' +
        '--ca-bundle "C:/My Repo/.emulator/9297/ca.pem" ' +
        "| docker login --username AWS --password-stdin 127.0.0.1:9297'",
    );
  });

  it('should save the image and import it through Playground instead of docker push', () => {
    // Act
    const unix = commandsFor('unix');
    const windows = commandsFor('windows');

    // Assert
    expect(unix.import).toBe(
      'docker save team/app:latest -o team-app.tar\n' +
        'curl --fail-with-body --data-binary "@team-app.tar" -H "Content-Type: application/x-tar" ' +
        '"http://localhost:5173/api/ecr/repositories/team%2Fapp/images/import?tag=latest"',
    );
    expect(windows.import).toContain('curl.exe --fail-with-body');
    expect(Object.values(unix).join('\n')).not.toContain('docker push');
  });

  it('should build, then pull from the emulator registry host', () => {
    // Act
    const { build, pull } = commandsFor('unix', 'web');

    // Assert
    expect(build).toBe('docker build -t web .');
    expect(pull).toBe('docker pull 127.0.0.1:9297/web:latest');
  });
});

describe('archiveFileName', () => {
  it('should replace the slashes of a namespaced name', () => {
    expect(archiveFileName('team/sub/app')).toBe('team-sub-app.tar');
  });
});
