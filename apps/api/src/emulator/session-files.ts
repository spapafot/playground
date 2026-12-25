import path from 'node:path';

export const CREDENTIALS_FILE_NAME = 'emulator_credentials';
export const CA_FILE_NAME = 'ca.pem';
const CONFIG_FILE_NAME = 'config';

export interface SessionFiles {
  configFile: string;
  credentialsFile: string;
  caFile: string;
}

/**
 * The files that the emulator writes for its clients, for the commands that a page shows. They
 * have forward slashes, which every shell on Windows takes too.
 */
export function sessionFiles(sessionDirectory: string): SessionFiles {
  const pathOf = (fileName: string) => path.join(sessionDirectory, fileName).replaceAll('\\', '/');
  return {
    configFile: pathOf(CONFIG_FILE_NAME),
    credentialsFile: pathOf(CREDENTIALS_FILE_NAME),
    caFile: pathOf(CA_FILE_NAME),
  };
}
