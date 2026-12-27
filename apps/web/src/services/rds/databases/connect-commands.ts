import type { Endpoint } from '../rds-types';

const POSTGRES_ENGINES = new Set(['postgres', 'aurora-postgresql']);
const MYSQL_ENGINES = new Set(['mysql', 'mariadb', 'aurora-mysql']);
const DEFAULT_POSTGRES_DATABASE = 'postgres';
const DEFAULT_POSTGRES_USER = 'postgres';
const DEFAULT_MYSQL_USER = 'admin';

export interface ConnectTarget {
  engine: string;
  endpoint: Endpoint | null;
  databaseName: string | null;
  masterUsername: string | null;
  /** The emulator's CA certificate on this computer; unknown until the health check answered. */
  caFile: string | undefined;
}

/**
 * How a client on this machine reaches a database: a ready-to-run command for the engines
 * the emulator serves, `unserved` for the records-only engines (Oracle, SQL Server, Db2), and
 * null while the emulator has published no endpoint yet.
 */
export type ConnectInfo =
  | {
      kind: 'postgres';
      command: string;
      /** The same command with a check of the server certificate. */
      verifyingCommand: string | null;
    }
  | { kind: 'mysql'; command: string }
  | { kind: 'unserved' };

/** Quotes a value inside a libpq connection string: the path of a file can contain spaces. */
function quoteConnectionValue(value: string): string {
  return `'${value.replace(/['\\]/g, '\\$&')}'`;
}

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
    const connection = `host=${host} port=${port} dbname=${database} user=${user}`;
    return {
      kind: 'postgres',
      // The emulator refuses unencrypted PostgreSQL logins (docs/screens/rds.md)
      command: `psql "${connection} sslmode=require"`,
      verifyingCommand: target.caFile
        ? `psql "${connection} sslmode=verify-full sslrootcert=${quoteConnectionValue(target.caFile)}"`
        : null,
    };
  }
  const user = target.masterUsername ?? DEFAULT_MYSQL_USER;
  return { kind: 'mysql', command: `mysql -h ${host} -P ${port} -u ${user} -p` };
}
