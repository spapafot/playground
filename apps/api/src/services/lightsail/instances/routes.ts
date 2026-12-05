import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema, tagsInputSchema } from '../lightsail-schemas.js';
import {
  createInstanceSnapshot,
  deleteInstanceSnapshot,
  getInstanceSnapshot,
  listInstanceSnapshots,
} from './instance-snapshots-service.js';
import {
  autoSnapshotSchema,
  createInstanceSnapshotSchema,
  createInstancesSchema,
  deleteInstanceQuerySchema,
  putPortsSchema,
} from './instances-schemas.js';
import {
  createInstances,
  deleteInstance,
  getInstance,
  getInstanceAccessInfo,
  getPortStates,
  listAutoSnapshots,
  listInstances,
  listOperations,
  putPublicPorts,
  rebootInstance,
  setAutoSnapshot,
  startInstance,
  stopInstance,
} from './instances-service.js';
import {
  createKeyPair,
  deleteKeyPair,
  downloadDefaultKeyPair,
  importKeyPair,
  listKeyPairs,
} from './key-pairs-service.js';
import {
  allocateStaticIp,
  attachStaticIp,
  detachStaticIp,
  getStaticIp,
  listStaticIps,
  releaseStaticIp,
} from './static-ips-service.js';

// An OpenSSH ssh-rsa line is under 1 KB even for a 4096-bit key
const MAX_PUBLIC_KEY_LENGTH = 16_384;

const createKeyPairSchema = z.object({
  keyPairName: resourceNameSchema,
  tags: tagsInputSchema.default([]),
});

const importKeyPairSchema = z.object({
  keyPairName: resourceNameSchema,
  publicKey: z.string().trim().min(1).max(MAX_PUBLIC_KEY_LENGTH),
});

const allocateStaticIpSchema = z.object({ staticIpName: resourceNameSchema });

const attachStaticIpSchema = z.object({ instanceName: resourceNameSchema });

function instanceRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/instances', async (c) => c.json({ instances: await listInstances(context) }))
    .post('/instances', validate('json', createInstancesSchema), async (c) =>
      c.json({ instances: await createInstances(context, c.req.valid('json')) }, 201),
    )
    .get('/instances/:name', async (c) =>
      c.json({ instance: await getInstance(context, c.req.param('name')) }),
    )
    .delete('/instances/:name', validate('query', deleteInstanceQuerySchema), async (c) => {
      const { forceDeleteAddOns } = c.req.valid('query');
      await deleteInstance(context, c.req.param('name'), forceDeleteAddOns);
      return c.body(null, 204);
    })
    .post('/instances/:name/start', async (c) => {
      await startInstance(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .post('/instances/:name/stop', async (c) => {
      await stopInstance(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .post('/instances/:name/reboot', async (c) => {
      await rebootInstance(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .get('/instances/:name/access-details', async (c) =>
      c.json({ accessDetails: await getInstanceAccessInfo(context, c.req.param('name')) }),
    )
    .get('/instances/:name/ports', async (c) =>
      c.json({ ports: await getPortStates(context, c.req.param('name')) }),
    )
    .put('/instances/:name/ports', validate('json', putPortsSchema), async (c) => {
      await putPublicPorts(context, c.req.param('name'), c.req.valid('json').ports);
      return c.body(null, 204);
    })
    .get('/instances/:name/operations', async (c) =>
      c.json({ operations: await listOperations(context, c.req.param('name')) }),
    )
    .get('/instances/:name/auto-snapshots', async (c) =>
      c.json({ autoSnapshots: await listAutoSnapshots(context, c.req.param('name')) }),
    )
    .put('/instances/:name/auto-snapshot', validate('json', autoSnapshotSchema), async (c) => {
      await setAutoSnapshot(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .post(
      '/instances/:name/snapshots',
      validate('json', createInstanceSnapshotSchema),
      async (c) => {
        const { snapshotName, tags } = c.req.valid('json');
        const instanceSnapshot = await createInstanceSnapshot(
          context,
          c.req.param('name'),
          snapshotName,
          tags,
        );
        return c.json({ instanceSnapshot }, 201);
      },
    );
}

function keyPairRoutes(context: LightsailContext): Hono {
  return (
    new Hono()
      .get('/key-pairs', async (c) => c.json({ keyPairs: await listKeyPairs(context) }))
      .post('/key-pairs', validate('json', createKeyPairSchema), async (c) => {
        const { keyPairName, tags } = c.req.valid('json');
        return c.json(await createKeyPair(context, keyPairName, tags), 201);
      })
      .post('/key-pairs/import', validate('json', importKeyPairSchema), async (c) => {
        const { keyPairName, publicKey } = c.req.valid('json');
        return c.json({ keyPair: await importKeyPair(context, keyPairName, publicKey) }, 201);
      })
      // A POST: the first call creates the default key pair
      .post('/key-pairs/default', async (c) => c.json(await downloadDefaultKeyPair(context)))
      .delete('/key-pairs/:name', async (c) => {
        await deleteKeyPair(context, c.req.param('name'));
        return c.body(null, 204);
      })
  );
}

function staticIpRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/static-ips', async (c) => c.json({ staticIps: await listStaticIps(context) }))
    .post('/static-ips', validate('json', allocateStaticIpSchema), async (c) =>
      c.json({ staticIp: await allocateStaticIp(context, c.req.valid('json').staticIpName) }, 201),
    )
    .get('/static-ips/:name', async (c) =>
      c.json({ staticIp: await getStaticIp(context, c.req.param('name')) }),
    )
    .post('/static-ips/:name/attach', validate('json', attachStaticIpSchema), async (c) => {
      await attachStaticIp(context, c.req.param('name'), c.req.valid('json').instanceName);
      return c.body(null, 204);
    })
    .post('/static-ips/:name/detach', async (c) => {
      await detachStaticIp(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .delete('/static-ips/:name', async (c) => {
      await releaseStaticIp(context, c.req.param('name'));
      return c.body(null, 204);
    });
}

function instanceSnapshotRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/instance-snapshots', async (c) =>
      c.json({ instanceSnapshots: await listInstanceSnapshots(context) }),
    )
    .get('/instance-snapshots/:name', async (c) =>
      c.json({ instanceSnapshot: await getInstanceSnapshot(context, c.req.param('name')) }),
    )
    .delete('/instance-snapshots/:name', async (c) => {
      await deleteInstanceSnapshot(context, c.req.param('name'));
      return c.body(null, 204);
    });
}

/**
 * Instances, key pairs, static IPs and instance snapshots. The networking and snapshots areas
 * build their pages on the static IP and instance snapshot routes.
 */
export function createInstancesRoutes(context: LightsailContext): Hono {
  return new Hono()
    .route('/', instanceRoutes(context))
    .route('/', keyPairRoutes(context))
    .route('/', staticIpRoutes(context))
    .route('/', instanceSnapshotRoutes(context));
}
