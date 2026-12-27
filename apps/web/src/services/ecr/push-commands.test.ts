import { describe, expect, it } from 'vitest';

import type { RegistryInfo } from './ecr-types';
import { buildPushCommands } from './push-commands';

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

  it('should build, tag and push to the emulator registry host', () => {
    // Act
    const { build, tag, push } = commandsFor('unix');

    // Assert
    expect(build).toBe('docker build -t team/app .');
    expect(tag).toBe('docker tag team/app:latest 127.0.0.1:9297/team/app:latest');
    expect(push).toBe('docker push 127.0.0.1:9297/team/app:latest');
  });
});
