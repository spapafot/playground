import {
  DeleteSecurityGroupCommand,
  DescribeSecurityGroupsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { CreateDBInstanceCommand, DeleteDBInstanceCommand, RDSClient } from '@aws-sdk/client-rds';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { Database } from './database-targets.js';

const live = createLambdaLiveContext();
/** Asks PostgreSQL whether it speaks TLS; it answers one byte, "S" or "N". */
const CONNECT_CODE = `import socket

def lambda_handler(event, context):
    with socket.create_connection((event['host'], event['port']), timeout=5) as connection:
        connection.sendall(bytes([0, 0, 0, 8, 4, 210, 22, 47]))
        return connection.recv(1).decode()
`;

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

describeLive('Lambda connections to RDS against the emulator', () => {
  it(
    'should connect a function to a database it can then reach',
    async () => {
      // Arrange
      const identifier = live.uniqueName();
      const rds = live.client('rds', (config) => new RDSClient(config));
      const ec2 = live.client('ec2', (config) => new EC2Client(config));
      live.onCleanUp(async () => {
        const { SecurityGroups: groups = [] } = await ec2.send(
          new DescribeSecurityGroupsCommand({}),
        );
        // The database group goes first: it refers to the function group
        const created = groups
          .filter(({ Description: text = '' }) => text.includes(identifier))
          .sort((a, b) => (b.GroupName ?? '').localeCompare(a.GroupName ?? ''));
        for (const { GroupId: groupId } of created) {
          await ec2.send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
        }
      });
      await rds.send(
        new CreateDBInstanceCommand({
          DBInstanceIdentifier: identifier,
          Engine: 'postgres',
          DBInstanceClass: 'db.t3.micro',
          AllocatedStorage: 20,
          MasterUsername: 'orders',
          MasterUserPassword: 'correct-horse-9',
        }),
      );
      live.onCleanUp(() =>
        rds.send(
          new DeleteDBInstanceCommand({
            DBInstanceIdentifier: identifier,
            SkipFinalSnapshot: true,
            DeleteAutomatedBackups: true,
          }),
        ),
      );
      const functionName = await live.createFunction({ runtime: 'python3.13', code: CONNECT_CODE });
      const path = `/lambda/functions/${functionName}`;
      const database = await live.waitFor('the database to be available', async () => {
        const { databases } = await live.expectOk<{ databases: Database[] }>(
          '/lambda/rds-databases',
        );
        return databases.find(
          (item) => item.identifier === identifier && item.status === 'available',
        );
      });

      // Act
      await live.expectOk(`${path}/rds-databases`, 'POST', { kind: 'instance', identifier });
      const { databases } = await live.expectOk<{ databases: Database[] }>(`${path}/rds-databases`);
      const { result } = await live.expectOk<{ result: { payload: string } }>(
        `${path}/invoke`,
        'POST',
        { payload: JSON.stringify({ host: database.endpoint, port: database.port }) },
      );

      // Assert
      expect(databases.map((item) => item.identifier)).toEqual([identifier]);
      expect(JSON.parse(result.payload)).toMatch(/^[SN]$/);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
