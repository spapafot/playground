// What the smoke scripts of CloudFront share: objects for the origin, requests to the address of
// a distribution, and the clean-up of the distributions.
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

import { api } from './smoke-run.mjs';

const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const ANSWER_TIMEOUT_MS = 60_000;
const ANSWER_POLL_MS = 500;
// Node sends none by default, and the core rules of a web ACL refuse a request without one
const USER_AGENT = 'playground-smoke';

export async function readApi(apiPath) {
  return (await api('GET', apiPath)).json();
}

export async function readDistribution(id) {
  return (await readApi(`/cloudfront/distributions/${id}`)).distribution;
}

export async function putObject(bucket, key, text) {
  const response = await fetch(
    `${API_URL}/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`,
    { method: 'PUT', headers: { 'Content-Type': 'text/html' }, body: text },
  );
  if (!response.ok) throw new Error(`Upload of ${key} answered ${response.status}`);
}

/** Asks the distribution as a client on this machine, which sends no Origin header. */
function ask(address, path, headers) {
  return new Promise((resolve, reject) => {
    http
      .get(
        `http://${address}${path}`,
        { headers: { 'User-Agent': USER_AGENT, ...headers } },
        (response) => {
          let body = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => (body += chunk));
          response.on('end', () =>
            resolve({
              status: response.statusCode,
              body,
              cache: response.headers['x-cache'] ?? '',
              headers: response.headers,
            }),
          );
        },
      )
      .on('error', reject);
  });
}

/** Tries `read` until it answers something. A failure of it counts as nothing. */
export async function waitForValue(what, read) {
  const deadline = Date.now() + ANSWER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await sleep(ANSWER_POLL_MS);
  }
  throw new Error(`Timed out while waiting for ${what}`);
}

/** A change reaches the edge a moment after the emulator has accepted it. */
export async function waitForAnswer(address, path, isExpected, what, headers = {}) {
  const deadline = Date.now() + ANSWER_TIMEOUT_MS;
  let last = 'nothing';
  while (Date.now() < deadline) {
    try {
      const answer = await ask(address, path, headers);
      if (isExpected(answer)) return;
      last = `${answer.status} ${answer.cache} ${answer.body.slice(0, 80)}`;
    } catch (error) {
      last = error.message;
    }
    await sleep(ANSWER_POLL_MS);
  }
  throw new Error(`${path} didn't answer with ${what}. Last answer: ${last}`);
}

export async function waitUntilDeployed(id) {
  await waitForValue(
    `distribution ${id} to be deployed`,
    async () => (await readDistribution(id)).status === 'Deployed',
  );
}

/** Finds what the run made by its name, so that it also finds what a failed step left. */
export async function deleteDistributions(prefix) {
  const { distributions } = await readApi('/cloudfront/distributions');
  for (const { id, isEnabled } of distributions.filter(({ name }) => name?.startsWith(prefix))) {
    if (isEnabled) {
      await api('PUT', `/cloudfront/distributions/${id}/state`, { isEnabled: false });
      await waitUntilDeployed(id);
    }
    await api('DELETE', `/cloudfront/distributions/${id}`);
  }
}
