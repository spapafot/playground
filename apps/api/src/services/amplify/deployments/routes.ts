import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { spoolToTemporaryFile, UploadTooLargeError } from '../../shared/temporary-file.js';
import type { AmplifyAreaRoutes } from '../amplify-context.js';
import { getBranch } from '../amplify-service.js';
import { deployFromSource, deployZip } from './deploy-service.js';
import { parseS3Location } from './deployment-source.js';
import type { SourceUrlTypeDto } from './job-mappers.js';
import {
  getJob,
  getJobLog,
  listArtifacts,
  listJobs,
  startReleaseJob,
  stopJob,
} from './jobs-service.js';

const MAX_ZIP_MEBIBYTES = 64;
const BYTES_PER_MEBIBYTE = 1024 * 1024;
const MAX_ZIP_BYTES = MAX_ZIP_MEBIBYTES * BYTES_PER_MEBIBYTE;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
// Not CORS-safelisted types, so a page on another origin cannot send them without a preflight,
// which the API never answers. Edge and Chrome on Windows label a .zip application/x-zip-compressed
const ZIP_CONTENT_TYPES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
]);

// AWS's limits: an app ID is "d" and up to 19 lowercase letters and digits, a branch name has up
// to 255 characters, a job ID is a number, a source URL has up to 3000 characters
const APP_ID_PATTERN = /^d[a-z0-9]{1,19}$/;
const MAX_BRANCH_NAME_LENGTH = 255;
const JOB_ID_PATTERN = /^\d{1,255}$/;
const MAX_SOURCE_URL_LENGTH = 3000;

/** Branch names may hold "/"; they arrive URL-encoded and Hono decodes them. */
export const branchParamsSchema = z.object({
  appId: z.string().regex(APP_ID_PATTERN, 'Enter an Amplify app ID, such as d1a2b3c4d5e6f7'),
  branch: z.string().min(1).max(MAX_BRANCH_NAME_LENGTH),
});

export const jobParamsSchema = branchParamsSchema.extend({
  jobId: z.string().regex(JOB_ID_PATTERN, 'A job ID is a number'),
});

function sourceUrlProblem(sourceUrl: string, sourceUrlType: SourceUrlTypeDto): string | null {
  if (sourceUrl.startsWith('s3://')) {
    const location = parseS3Location(sourceUrl);
    if (!location) return 'Enter an S3 location such as s3://<bucket>/<key>.';
    const namesAnObject = location.key !== '' && !location.key.endsWith('/');
    if (sourceUrlType === 'ZIP' && !namesAnObject) {
      return 'A ZIP source names an object, such as s3://<bucket>/site.zip.';
    }
    return null;
  }
  if (sourceUrlType === 'BUCKET_PREFIX') {
    return 'A BUCKET_PREFIX source is an S3 location, such as s3://<bucket>/<prefix>/.';
  }
  if (!z.httpUrl().safeParse(sourceUrl).success) {
    return 'Enter an s3:// location or an http:// or https:// URL.';
  }
  return null;
}

export const sourceDeploymentSchema = z
  .object({
    sourceUrl: z.string().trim().min(1).max(MAX_SOURCE_URL_LENGTH),
    sourceUrlType: z.enum(['ZIP', 'BUCKET_PREFIX']),
  })
  .superRefine((input, issues) => {
    const message = sourceUrlProblem(input.sourceUrl, input.sourceUrlType);
    if (message) issues.addIssue({ code: 'custom', path: ['sourceUrl'], message });
  });

export const startJobSchema = z.object({ jobType: z.literal('RELEASE') });

function mediaTypeOf(contentType: string | undefined): string {
  return (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

const UNSUPPORTED_MEDIA_TYPE_BODY = errorBody(
  'UNSUPPORTED_MEDIA_TYPE',
  'Send the zip file with "Content-Type: application/zip".',
);
const PAYLOAD_TOO_LARGE_BODY = errorBody(
  'PAYLOAD_TOO_LARGE',
  `The zip file is larger than ${MAX_ZIP_MEBIBYTES} MiB. Deploy a smaller build output, or ` +
    'upload it to Amazon S3 and deploy from there.',
);
const EMPTY_BODY = errorBody('VALIDATION_ERROR', 'body: Send the zip file of the build output.');

/** Manual deployments and the jobs (deployments and builds) of a branch. */
export const createDeploymentsRoutes: AmplifyAreaRoutes = (context) =>
  new Hono()
    .post(
      '/apps/:appId/branches/:branch/deployments',
      validate('param', branchParamsSchema),
      async (c) => {
        if (!ZIP_CONTENT_TYPES.has(mediaTypeOf(c.req.header('content-type')))) {
          return c.json(UNSUPPORTED_MEDIA_TYPE_BODY, HTTP_UNSUPPORTED_MEDIA_TYPE);
        }
        if (Number(c.req.header('content-length')) > MAX_ZIP_BYTES) {
          return c.json(PAYLOAD_TOO_LARGE_BODY, HTTP_PAYLOAD_TOO_LARGE);
        }
        const body = c.req.raw.body;
        if (!body) return c.json(EMPTY_BODY, 400);
        const { appId, branch } = c.req.valid('param');
        // Fail before the upload is spooled when the app or branch does not exist
        await getBranch(context, appId, branch);

        let archive: Awaited<ReturnType<typeof spoolToTemporaryFile>>;
        try {
          archive = await spoolToTemporaryFile(body, {
            directoryPrefix: 'playground-amplify-',
            fileName: 'deployment.zip',
            maxBytes: MAX_ZIP_BYTES,
          });
        } catch (error) {
          if (error instanceof UploadTooLargeError) {
            return c.json(PAYLOAD_TOO_LARGE_BODY, HTTP_PAYLOAD_TOO_LARGE);
          }
          throw error;
        }
        try {
          if (archive.size === 0) return c.json(EMPTY_BODY, 400);
          const job = await deployZip(context, appId, branch, {
            path: archive.archivePath,
            size: archive.size,
          });
          return c.json({ job }, 201);
        } finally {
          await archive.cleanUp();
        }
      },
    )
    .post(
      '/apps/:appId/branches/:branch/deployments/source',
      validate('param', branchParamsSchema),
      validate('json', sourceDeploymentSchema),
      async (c) => {
        const { appId, branch } = c.req.valid('param');
        const job = await deployFromSource(context, appId, branch, c.req.valid('json'));
        return c.json({ job }, 201);
      },
    )
    .get('/apps/:appId/branches/:branch/jobs', validate('param', branchParamsSchema), async (c) => {
      const { appId, branch } = c.req.valid('param');
      return c.json({ jobs: await listJobs(context, appId, branch) });
    })
    .post(
      '/apps/:appId/branches/:branch/jobs',
      validate('param', branchParamsSchema),
      validate('json', startJobSchema),
      async (c) => {
        const { appId, branch } = c.req.valid('param');
        return c.json({ job: await startReleaseJob(context, appId, branch) }, 201);
      },
    )
    .get(
      '/apps/:appId/branches/:branch/jobs/:jobId',
      validate('param', jobParamsSchema),
      async (c) => {
        const { appId, branch, jobId } = c.req.valid('param');
        return c.json({ job: await getJob(context, { appId, branchName: branch, jobId }) });
      },
    )
    .get(
      '/apps/:appId/branches/:branch/jobs/:jobId/log',
      validate('param', jobParamsSchema),
      async (c) => {
        const { appId, branch, jobId } = c.req.valid('param');
        return c.json({ steps: await getJobLog(context, { appId, branchName: branch, jobId }) });
      },
    )
    .post(
      '/apps/:appId/branches/:branch/jobs/:jobId/stop',
      validate('param', jobParamsSchema),
      async (c) => {
        const { appId, branch, jobId } = c.req.valid('param');
        return c.json({ job: await stopJob(context, { appId, branchName: branch, jobId }) });
      },
    )
    .get(
      '/apps/:appId/branches/:branch/jobs/:jobId/artifacts',
      validate('param', jobParamsSchema),
      async (c) => {
        const { appId, branch, jobId } = c.req.valid('param');
        const artifacts = await listArtifacts(context, { appId, branchName: branch, jobId });
        return c.json({ artifacts });
      },
    );
