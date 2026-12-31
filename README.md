# Playground

A local web console for [AWS Emulator](https://github.com/aws/aws-emulator). It looks and works like the AWS Management Console, but everything runs on your computer. You don't need an AWS account.

[Docker Hub](https://hub.docker.com/r/spapafot/playground) · [Service coverage](docs/service-coverage.md) · [Releases](https://github.com/spapafot/playground/releases)

![Console Home with recently visited services, resource counts and the emulator's health](docs/images/console-home.png)

## Quick start

### With Docker (recommended)

The image on [Docker Hub](https://hub.docker.com/r/spapafot/playground) holds both the emulator and the console:

```bash
docker run --detach --name playground --memory 2g -p 127.0.0.1:8787:8787 -p 127.0.0.1:4566:4566 spapafot/playground:1.7.0-aws1.0.1502-amd64
```

- **Console:** open http://127.0.0.1:8787
- **Your applications:** send AWS calls to `http://127.0.0.1:4566`. The [Docker guide](docs/docker.md#connect-a-local-application) shows how to get the credentials.

The image is for AMD64. On ARM64, [build it from this repository](docs/docker.md#from-this-repository).

### With npx

If AWS Emulator [already runs](https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html) on your computer, start only the console. This needs Node.js 24 or later:

```bash
npx --yes https://github.com/spapafot/playground/releases/download/v1.7.0/emulator-playground-1.7.0.tgz
```

Open http://127.0.0.1:8787. Add `--help` to see the options.

## Features

- **Familiar pages:** create, edit and delete resources with pages and forms like those in AWS.
- **More than lists:** edit and test Lambda functions, query DynamoDB tables, browse S3 buckets, read logs and metrics, and follow Step Functions executions.
- **Works with your tools:** resources that you create with the AWS CLI, an SDK or CloudFormation show up in the console.
- **30 services:**

| Category                | Services                                                     |
| ----------------------- | ------------------------------------------------------------ |
| Compute and containers  | EC2, Lambda, Lightsail, ECS, ECR                             |
| Storage and databases   | S3, DynamoDB, Aurora and RDS                                 |
| Networking              | VPC, API Gateway, CloudFront, Route 53                       |
| Messaging and streaming | SQS, SNS, EventBridge, Step Functions, Kinesis, Firehose     |
| Security                | IAM, Cognito, KMS, Secrets Manager, Certificate Manager, WAF |
| Management              | CloudWatch, CloudFormation, Parameter Store                  |
| AI and web              | Bedrock, Bedrock AgentCore, Amplify                          |

The [service coverage](docs/service-coverage.md) lists what works in each service and what is missing.

## Good to know

- The emulator keeps everything in memory. When it stops, all resources are gone.
- Version 1.7.0 is tested with AWS Emulator 1.0.1502. An older emulator can lack operations that some pages need.
- The Docker image doesn't open the ports that databases, load balancers, HTTP APIs and CloudFront distributions use. To connect to them, [run Playground from source](#run-from-source).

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

## Run from source

You need Node.js 24 or later and Docker.

```bash
git clone https://github.com/spapafot/playground.git
cd playground
npm install
npm run emulator   # starts AWS Emulator in Docker
npm run dev        # starts the console on http://localhost:5173
```

On Linux, run `mkdir -p ~/.aws/emulator` first, so that the console can read the emulator's files. `npm run emulator:stop` stops the emulator.

## License

[MIT](LICENSE). The service icons are [Lucide](https://lucide.dev) glyphs ([ISC](apps/web/public/service-icons/LICENSE)).

Playground is an independent community project. It is not an AWS product and is not affiliated with or endorsed by AWS.
