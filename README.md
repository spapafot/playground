# Playground

A local web console for [AWS Emulator](https://github.com/aws/aws-emulator).

Playground is an independent community project. It is not an AWS product and is not affiliated with or endorsed by AWS.

![Console Home with recently visited services, resource counts and the emulator's health](docs/images/console-home.png)

## Quick start

Start AWS Emulator as in AWS's own guides (the Linux package or [Getting started with Docker](https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html)), then run the console with Node.js 24+:

```bash
npx --yes https://github.com/spapafot/playground/releases/download/v1.7.0/emulator-playground-1.7.0.tgz
```

Open `http://127.0.0.1:8787`. `--help` lists the options, such as `--port` and `--endpoint`.

Tested with AWS Emulator 1.0.1502. Playground follows the emulator's latest release; an older one can miss operations that pages rely on.

### Run the emulator and console in one container

From a checkout, with Docker running:

```bash
npm run docker:up
```

This builds the combined image locally. The console is at `http://127.0.0.1:8787`; AWS SDKs use
`http://127.0.0.1:4566` with the emulator's generated credentials. It also works from another
container on the same Compose network at `http://playground:4566`.

See [the Docker guide](docs/docker.md) for credentials, an S3 example, and networking.
All emulated resources are temporary and disappear when the container stops. The session volume
holds connection files only. Stop with `npm run docker:stop`.

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/images/s3-objects.png" alt="S3 objects list of a bucket folder">
      <p>S3: browse a bucket's folders and objects</p>
    </td>
    <td width="50%">
      <img src="docs/images/dynamodb-items.png" alt="DynamoDB items returned by a table scan">
      <p>DynamoDB: scan and query a table's items</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/images/lambda-code.png" alt="Lambda code editor with the results of a test event">
      <p>Lambda: edit, deploy and test a function's code</p>
    </td>
    <td width="50%">
      <img src="docs/images/vpc-resource-map.png" alt="VPC details and resource map">
      <p>VPC: a VPC's details and resource map</p>
    </td>
  </tr>
</table>

## Requirements

To run from source:

- Node.js 24+
- Docker

## Run from source

```bash
npm install
npm run emulator   # builds and starts AWS Emulator on https://127.0.0.1:9297
npm run dev        # API on http://127.0.0.1:8787, web on http://localhost:5173
```

The Docker builds use the emulator release that Playground was tested with. AWS offers only its newest package for download, so the tested one comes from an earlier Playground image. Set `EMULATOR_SOURCE=latest` for the newest one. ARM64 builds always get the newest.

Stop the emulator with `npm run emulator:stop`. The emulator keeps everything in memory, so stopping it deletes all resources.

On Linux, run `mkdir -p ~/.aws/emulator` before the first `npm run emulator`. Otherwise Docker creates the directory owned by root and the backend can't read the emulator's files.

### Run the built console

The built console serves the web app and the API from one port, `http://127.0.0.1:8787`. It works with any emulator that writes its files to `~/.aws/emulator`: the one above, or one started as in AWS's own guides (the Linux package or [Getting started with Docker](https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html)).

```bash
npm run build && npm start   # from this checkout
npm run package              # or build one package, release/emulator-playground-<version>.tgz
npx --yes ./release/emulator-playground-<version>.tgz [--port 8787] [--endpoint https://127.0.0.1:9297] [--emulator-dir <dir>]
```

`--help` lists the options. A shell set up as in [Pointing your AWS SDK at AWS Emulator](https://docs.aws.amazon.com/emulator/latest/userguide/point-sdk-to-emulator.html) needs none: Playground reads `AWS_ENDPOINT_URL`. Pass the tarball as a relative path starting with `./`; npx doesn't read a bare `C:/...` path as a file. The package is not published to the npm registry: each GitHub release carries the tarball.

## How it fits together

```text
Browser (React + Vite + Cloudscape)
   |  /api/*
Hono backend (AWS SDK v3)
   |  https://127.0.0.1:9297, SigV4, emulator CA
AWS Emulator (Docker)
```

- The emulator refuses requests from browsers, so every AWS call goes through the backend.
- On each start the emulator writes new credentials and a CA certificate to `~/.aws/emulator/9297/`. The backend re-reads them when they change, so it survives emulator restarts.
- The backend holds the emulator's credentials, so it answers only local requests. It refuses requests whose host name isn't `localhost`, `127.0.0.1` or `[::1]`, which blocks DNS rebinding. It also refuses requests that carry an `Origin` from another site, so a web page you visit can't drive the emulator through it.
- Operations the emulator has not implemented return `501`; the API reports them as `UNSUPPORTED`.

## Configuration

| Variable                | Default                                           | Purpose                                                     |
| ----------------------- | ------------------------------------------------- | ----------------------------------------------------------- |
| `EMULATOR_ENDPOINT`     | `AWS_ENDPOINT_URL`, else `https://127.0.0.1:9297` | Emulator URL used by the backend                            |
| `EMULATOR_DIR`          | `~/.aws/emulator`                                 | Directory the emulator shares its credentials in            |
| `EMULATOR_REGION`       | `us-east-1`                                       | Region used for every client                                |
| `EMULATOR_PORT`         | `9297`                                            | Port used by Docker Compose                                 |
| `EMULATOR_SOURCE`       | `pinned`                                          | Set to `latest` to build with AWS's newest emulator         |
| `EMULATOR_TELEMETRY`    | `off`                                             | Set to `on` to let the emulator send usage telemetry to AWS |
| `API_PORT` / `API_HOST` | `8787` / `127.0.0.1`                              | Backend listen address                                      |
| `WEB_PORT`              | `5173`                                            | Web dev server port; Vite sends `/api` to `API_PORT`        |

Docker Compose also publishes `127.0.0.1:9300-9396`, the ports on which the emulator serves resources with an endpoint of their own (databases, load balancers, HTTP and WebSocket APIs, custom domain names, CloudFront distributions, function URLs and the ECR registry), so a client on this machine can connect to them. An emulator container that was created with a smaller range has to be created again to get all of these ports: run `npm run emulator`, which deletes the resources in the old container.

A second checkout (for example a git worktree) can run next to the main one with its own ports. It finds the same emulator files in `~/.aws/emulator`: `API_PORT=8788 WEB_PORT=5174 npm run dev`. The smoke and fidelity scripts then need `PLAYGROUND_WEB_URL=http://localhost:5174` (default `http://localhost:5173`), and the smoke scripts `PLAYGROUND_API_URL=http://127.0.0.1:8788/api` (default `http://127.0.0.1:8787/api`).

## Commands

```bash
npm test             # unit tests for API and web
npm run test:live    # API tests against the running emulator (skipped when it is down)
npm run typecheck
npm run lint
npm run build
npm start            # the built console on http://127.0.0.1:8787 (after npm run build)
npm run package      # the built console as release/emulator-playground-<version>.tgz, for npx
node scripts/smoke/<service>.mjs   # browser smoke test (needs API, web and emulator running)
npm run smoke [-- <prefix> ...]    # every smoke script in turn, or those starting with a prefix
node scripts/fidelity/compare.mjs <capture.html> <Playground path> --out <dir>   # side by side with a console capture
node scripts/data/build-instance-types.mjs <csv>   # EC2 instance type catalog from the console's CSV export
```

The fidelity script renders a saved console capture (offline, JavaScript off) and the matching Playground page at the same viewport and writes both screenshots plus a side-by-side image. Write its output outside the repository: capture screenshots show account data.

`test:live` skips its tests when the emulator is not reachable. Set `PLAYGROUND_REQUIRE_EMULATOR=1` to make that a failure instead. The smoke scripts drive the installed Microsoft Edge through `playwright-core`, so nothing is downloaded.

## Adding a service

1. Spec: write `docs/screens/<service>.md` from the console captures first (labels verbatim, account values replaced).
2. Backend: add `apps/api/src/services/<service>/` with `<service>-service.ts`, `routes.ts` and an `index.ts` that exports a `ServiceModule` (id, name, resource label, routes, resource count). Build the SDK client with `clients.provider('<service>', (base) => new XClient(base))`. Add the module to `apps/api/src/services/index.ts`.
3. Frontend: add `apps/web/src/services/<service>/` with its pages and a `ServiceDefinition` (including `category`), and add it to `apps/web/src/services/registry.ts`. Call the API through `request` from `src/api/client.ts`.
4. Tests: unit tests next to the code, a `<service>.live.test.ts` using `describeLive` from `apps/api/src/test/live-emulator.ts`, and `scripts/smoke/<service>.mjs`.

`DESIGN.md` holds the visual rules, and `docs/service-coverage.md` lists what each service has and is missing.

## License

MIT, see [`LICENSE`](LICENSE).

The service icons are [Lucide](https://lucide.dev) glyphs (ISC), see [`apps/web/public/service-icons/LICENSE`](apps/web/public/service-icons/LICENSE). The package also ships `THIRD_PARTY_NOTICES.md` with the licenses of the third-party code bundled into its web app.
