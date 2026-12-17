import { liveApp } from '../../test/live-emulator.js';

const HTTP_NO_CONTENT = 204;

export interface LiveResponse<Body> {
  status: number;
  body: Body;
}

/** Calls /api/s3<path> on an app wired to the emulator; a 204 answers with a null body. */
export async function sendS3<Body = Record<string, unknown>>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<LiveResponse<Body>> {
  const response = await liveApp().request(`/api/s3${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Body };
}

/** Uploads text through the API, the way the Upload page does. */
export async function putTextObject(
  bucket: string,
  key: string,
  text: string,
  query: Record<string, string> = {},
): Promise<void> {
  const search = new URLSearchParams({ key, ...query });
  const response = await liveApp().request(`/api/s3/buckets/${bucket}/object?${search}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain' },
    body: text,
  });
  if (!response.ok) throw new Error(`Upload of ${key} failed: ${await response.text()}`);
}

/** Empties and deletes the buckets a test made; one that is gone already is not an error. */
export async function removeBuckets(buckets: string[]): Promise<void> {
  for (const bucket of buckets) {
    await sendS3(`/buckets/${bucket}/empty`, 'POST');
    await sendS3(`/buckets/${bucket}`, 'DELETE');
  }
}
