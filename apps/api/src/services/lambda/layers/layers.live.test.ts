import { afterAll, expect, it } from 'vitest';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { FunctionLayerDetail, LayerVersion, LayerVersionDetail } from './layers-service.js';

const live = createLambdaLiveContext();
const HTTP_NOT_FOUND = 404;

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

function layerZip(value: number): string {
  const archive = zipSync({
    'nodejs/node_modules/lc-value/index.js': strToU8(`module.exports = ${value};`),
  });
  return Buffer.from(archive).toString('base64');
}

describeLive('Lambda layers against the emulator', () => {
  it(
    'should give a function the code of the chosen layer version',
    async () => {
      // Arrange
      const layerName = uniqueName('lc-lam');
      const versionsPath = `/lambda/layers/${layerName}/versions`;
      const { layerVersion: first } = await live.expectOk<{ layerVersion: LayerVersion }>(
        '/lambda/layers',
        'POST',
        { layerName, compatibleRuntimes: ['nodejs22.x'], content: { zipFile: layerZip(1) } },
      );
      const { layerVersion: second } = await live.expectOk<{ layerVersion: LayerVersion }>(
        versionsPath,
        'POST',
        { description: 'Second', content: { zipFile: layerZip(2) } },
      );
      const functionName = await live.createFunction({
        code: "import { createRequire } from 'node:module';\nconst load = createRequire(import.meta.url);\nexport const handler = async () => load('/opt/nodejs/node_modules/lc-value');\n",
      });

      // Act
      await live.expectOk(`/lambda/functions/${functionName}/configuration`, 'PATCH', {
        layers: [second.layerVersionArn],
      });
      const { result } = await live.expectOk<{ result: { payload: string } }>(
        `/lambda/functions/${functionName}/invoke`,
        'POST',
        { payload: '{}' },
      );
      const { layers } = await live.expectOk<{ layers: FunctionLayerDetail[] }>(
        `/lambda/functions/${functionName}/layers`,
      );
      const { layerVersion } = await live.expectOk<{ layerVersion: LayerVersionDetail }>(
        `${versionsPath}/2`,
      );

      // Assert
      expect(result.payload).toBe('2');
      expect(layers).toMatchObject([{ mergeOrder: 1, layerName, version: 2 }]);
      expect(layerVersion).toMatchObject({ description: 'Second', functionNames: [functionName] });

      // Clean up, which also proves the delete
      await live.expectOk(`${versionsPath}/${first.version}`, 'DELETE');
      await live.expectOk(`${versionsPath}/${second.version}`, 'DELETE');
      expect((await live.send(versionsPath)).status).toBe(HTTP_NOT_FOUND);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should replace, rename, download and move a package to the other architecture',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}`;
      const archive = zipSync({
        'index.mjs': strToU8('export const handler = async () => 7;\n'),
        'notes.txt': strToU8('notes'),
      });

      // Act
      await live.expectOk(`${path}/package`, 'PUT', {
        zipFile: Buffer.from(archive).toString('base64'),
      });
      await live.expectOk(`${path}/code`, 'PUT', {
        renamedPaths: [{ from: 'notes.txt', to: 'docs/notes.txt' }],
      });
      const { function: moved } = await live.expectOk<{ function: { architectures: string[] } }>(
        `${path}/architecture`,
        'PUT',
        { architecture: 'arm64' },
      );
      const download = await live.app.request(`/api${path}/package`);
      const entries = unzipSync(new Uint8Array(await download.arrayBuffer()));
      const { result } = await live.expectOk<{ result: { payload: string } }>(
        `${path}/invoke`,
        'POST',
        { payload: '{}' },
      );

      // Assert
      expect(Object.keys(entries).sort()).toEqual(['docs/notes.txt', 'index.mjs']);
      expect(moved.architectures).toEqual(['arm64']);
      expect(result.payload).toBe('7');
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
