import type { Endpoint } from '../rds-types';

const POSTGRES_ENGINES = new Set(['postgres', 'aurora-postgresql']);
const MYSQL_ENGINES = new Set(['mysql', 'mariadb', 'aurora-mysql']);
const DEFAULT_POSTGRES_DATABASE = 'postgres';
const DEFAULT_POSTGRES_USER = 'postgres';
const DEFAULT_MYSQL_USER = 'admin';
const DEFAULT_EMULATOR_PORT = '9297';

export interface ConnectTarget {
  engine: string;
  endpoint: Endpoint | null;
  databaseName: string | null;
  masterUsername: string | null;
}

/**
 * How a client on this machine reaches a database: a ready-to-run command for the engines
 * the emulator serves, `unserved` for the records-only engines (Oracle, SQL Server, Db2), and
 * null while the emulator has published no endpoint yet.
 */
export type ConnectInfo =
  { kind: 'postgres'; command: string } | { kind: 'mysql'; command: string } | { kind: 'unserved' };

export function buildConnectInfo(target: ConnectTarget): ConnectInfo | null {
  const isPostgres = POSTGRES_ENGINES.has(target.engine);
  const isMysql = MYSQL_ENGINES.has(target.engine);
  if (!isPostgres && !isMysql) return { kind: 'unserved' };
  const host = target.endpoint?.address;
  const port = target.endpoint?.port;
  if (!host || port === null || port === undefined) return null;
  if (isPostgres) {
    const database = target.databaseName ?? DEFAULT_POSTGRES_DATABASE;
    const user = target.masterUsername ?? DEFAULT_POSTGRES_USER;
    // The emulator refuses unencrypted PostgreSQL logins (docs/screens/rds.md)
    return {
      kind: 'postgres',
      command: `psql "host=${host} port=${port} dbname=${database} user=${user} sslmode=require"`,
    };
  }
  const user = target.masterUsername ?? DEFAULT_MYSQL_USER;
  return { kind: 'mysql', command: `mysql -h ${host} -P ${port} -u ${user} -p` };
}

/** The emulator writes its CA certificate next to its credentials, in .emulator/<port>/. */
export function emulatorCaPath(emulatorEndpoint: string | undefined): string {
  let port = DEFAULT_EMULATOR_PORT;
  if (emulatorEndpoint) {
    try {
      port = new URL(emulatorEndpoint).port || DEFAULT_EMULATOR_PORT;
    } catch {
      // A malformed endpoint keeps the default folder
    }
  }
  return `.emulator/${port}/ca.pem`;
}
