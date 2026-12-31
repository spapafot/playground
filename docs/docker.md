# Emulator and console in one image

The combined image runs the upstream AWS Emulator, an HTTP gateway for SDK requests, and the
built Playground console. It uses upstream service implementations; the console's JSON endpoints
are separate from the AWS APIs. Release images are on Docker Hub as
`spapafot/playground:<version>-aws<emulator>-amd64`: the Playground version, then the AWS Emulator
release the image holds and was tested with. You can also build the image from this repository.

## Start

### From Docker Hub

```bash
docker run --detach --name playground --memory 2g -p 127.0.0.1:8787:8787 -p 127.0.0.1:4566:4566 spapafot/playground:1.7.0-aws1.0.1502-amd64
```

The container is healthy once the console has connected to the emulator. Stop it with
`docker stop playground`; resource state is lost.

### From this repository

With Docker running:

```bash
npm run docker:up
```

The command builds `playground/local:dev` and waits for the console to connect to the emulator.
The default ports are:

| Address                  | Purpose                                                |
| ------------------------ | ------------------------------------------------------ |
| `http://127.0.0.1:8787`  | Playground console                                     |
| `http://127.0.0.1:4566`  | AWS-compatible API endpoint for local applications     |
| `http://playground:4566` | Same endpoint for applications on this Compose network |

The host ports bind to loopback. The gateway uses HTTP for local development and preserves
signed requests while forwarding to the emulator over HTTPS with its generated CA. The emulator
still validates credentials and retains its browser restrictions. The console retains its local
host and origin checks. Use server-side SDK clients; direct browser access is not supported by
this image.

If 8787 or 4566 is in use, stop the conflicting local server or change the host side of the port
mapping in `compose.playground.yml`. The internal ports stay the same.

## Connect a local application

Credentials are generated at startup and rotate on restart. They work only with this emulator.
Do not use real AWS credentials. Copy the generated profile into an ignored local directory:

```bash
mkdir .playground-session
docker compose -f compose.playground.yml cp playground:/home/emulator/.aws/emulator/9297/emulator_credentials .playground-session/credentials
```

For a container started with `docker run`, use
`docker cp playground:/home/emulator/.aws/emulator/9297/emulator_credentials .playground-session/credentials`.

Set these variables in the terminal that runs the application.

PowerShell:

```powershell
$env:AWS_SHARED_CREDENTIALS_FILE = (Resolve-Path .playground-session/credentials).Path
$env:AWS_PROFILE = 'default'
$env:AWS_REGION = 'us-east-1'
$env:AWS_ENDPOINT_URL = 'http://127.0.0.1:4566'
```

Bash:

```bash
export AWS_SHARED_CREDENTIALS_FILE="$PWD/.playground-session/credentials"
export AWS_PROFILE=default
export AWS_REGION=us-east-1
export AWS_ENDPOINT_URL=http://127.0.0.1:4566
```

Copy the file again after restarting the container. A long-running client may also need to be
recreated after credentials rotate. The gateway means clients need no custom certificate setup.

## S3 example

In a Node.js project, install `@aws-sdk/client-s3` and save this as `example.mjs`:

```js
import {
  S3Client,
  CreateBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';

const s3 = new S3Client({
  endpoint: process.env.AWS_ENDPOINT_URL,
  region: 'us-east-1',
  forcePathStyle: true,
  // The standard credential chain reads AWS_SHARED_CREDENTIALS_FILE.
});

await s3.send(new CreateBucketCommand({ Bucket: 'my-app-uploads' }));
await s3.send(
  new PutObjectCommand({
    Bucket: 'my-app-uploads',
    Key: 'hello.txt',
    Body: 'Hello from Playground!',
  }),
);
const object = await s3.send(
  new GetObjectCommand({
    Bucket: 'my-app-uploads',
    Key: 'hello.txt',
  }),
);
console.log(await object.Body.transformToString());
s3.destroy();
```

Run `node example.mjs`. It prints `Hello from Playground!`. Open the S3 console to inspect the
same bucket and object. All supported AWS APIs are served by the emulator; the set of console
pages does not restrict SDK access.

For SQS, configure `useQueueUrlAsEndpoint: false` on the JavaScript SDK client so subsequent
calls continue to use the configured local gateway regardless of the queue URL returned upstream.

## An application in the same Compose stack

Extend `compose.playground.yml` with your application:

```yaml
services:
  app:
    build: ./your-app
    user: '1000:1000'
    depends_on:
      playground:
        condition: service_healthy
    environment:
      AWS_ENDPOINT_URL: http://playground:4566
      AWS_REGION: us-east-1
      AWS_PROFILE: default
      AWS_SHARED_CREDENTIALS_FILE: /run/playground/9297/emulator_credentials
    volumes:
      - playground-session:/run/playground:ro
```

The connection file is owned by UID 1000 and has restricted permissions, so the consuming
process needs permission to read it. The example runs the app as the same UID. Check your SDK's
support for endpoint and shared-profile environment variables; explicit client configuration
works when an SDK does not read them. Enable path-style addressing for S3.

## Lifecycle and limitations

- **No persistence:** buckets, objects, queues and other resources disappear on stop, restart
  or crash. `playground-session` stores generated connection files, not resource state.
- **Upstream coverage:** implemented operations and limitations are those of the bundled
  AWS Emulator. A build takes the release that Playground was tested with, or AWS's newest one
  with `EMULATOR_SOURCE=latest`, and always on ARM64. Its RPM version is recorded in
  `/etc/playground-emulator-version` and printed at startup. No persistence timeline is assumed.
- **Process supervision:** failure of either the emulator or console stops the container.
  Docker health checks require the console to connect successfully to the emulator. Shutdown
  signals are forwarded to both processes.
- **Additional resource listeners:** the emulator serves databases, load balancers, HTTP and
  WebSocket APIs, custom domain names, CloudFront distributions, function URLs and the ECR registry
  on ports of their own, which this image does not publish. To connect to them from this machine, run the emulator from
  the repository with `npm run emulator`: its Compose file publishes `127.0.0.1:9300-9396` for
  them. An emulator container that was created with a smaller range has to be created again to get
  all of these ports; the same command does that and deletes the resources in the old container.
  This image is validated with ordinary S3, SQS and EventBridge API traffic.
- **Telemetry:** off by default. Set `EMULATOR_TELEMETRY=on` to opt in.
- **Architectures:** the Dockerfile builds for AMD64 and ARM64. AMD64 gets the tested emulator release, ARM64
  AWS's newest one. Validate each architecture before publishing it; local testing covers AMD64.

Verified locally on 2026-12-31 with AWS Emulator 1.0.1502 on AMD64. The combined image is
approximately 1.9 GiB uncompressed, including the full upstream emulator.

```bash
npm run docker:stop    # Stops the stack; resource state is lost
npm run docker:build   # Builds without starting the stack
npm run test:docker    # Tests the built image in an isolated temporary stack
```

The image test exercises signed SDK calls from another container and through a published host
port, S3 binary uploads with default checksums, errors, EventBridge delivery to SQS, the console,
restart behavior and engine failure. It removes only the test containers, volume and network
that it creates.

The image includes Playground's MIT license and web dependency notices in `/opt/playground`,
Node.js's license in `/usr/share/licenses/node/LICENSE`, and the emulator package's third-party
licenses in `/opt/aws-emulator/THIRD_PARTY_LICENSES`.
AWS Emulator is a separate upstream component: see its
[license information](https://github.com/aws/aws-emulator#license) for CC0-1.0 and vendored
Apache-2.0 code. Preserve the upstream package's notices when redistributing the image.
