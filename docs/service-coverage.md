# Service coverage

What Playground has built of each service's AWS console, and what is missing. Checked against AWS Emulator 1.0.1341. Each service links to a page that lists its console areas one by one.

<!-- coverage:start -->

| Service                                                   | Built | Partial | Missing | Not supported | Out of scope |
| --------------------------------------------------------- | ----- | ------- | ------- | ------------- | ------------ |
| [Shell and Console Home](service-coverage/shell.md)       | 24    | 0       | 0       | 0             | 10           |
| [S3](service-coverage/s3.md)                              | 56    | 4       | 0       | 1             | 2            |
| [SQS](service-coverage/sqs.md)                            | 28    | 0       | 0       | 0             | 0            |
| [DynamoDB](service-coverage/dynamodb.md)                  | 43    | 2       | 0       | 0             | 6            |
| [SNS](service-coverage/sns.md)                            | 38    | 2       | 0       | 0             | 0            |
| [EventBridge](service-coverage/eventbridge.md)            | 50    | 0       | 0       | 2             | 4            |
| [IAM](service-coverage/iam.md)                            | 51    | 3       | 0       | 4             | 3            |
| [CloudWatch](service-coverage/cloudwatch.md)              | 71    | 3       | 0       | 2             | 12           |
| [Lambda](service-coverage/lambda.md)                      | 57    | 1       | 0       | 1             | 8            |
| [API Gateway](service-coverage/apigateway.md)             | 46    | 2       | 0       | 0             | 1            |
| [EC2](service-coverage/ec2.md)                            | 185   | 4       | 0       | 12            | 35           |
| [VPC](service-coverage/vpc.md)                            | 98    | 0       | 0       | 19            | 21           |
| [ECS](service-coverage/ecs.md)                            | 44    | 1       | 0       | 3             | 5            |
| [ECR](service-coverage/ecr.md)                            | 29    | 1       | 0       | 0             | 2            |
| [Cognito](service-coverage/cognito.md)                    | 89    | 1       | 0       | 5             | 4            |
| [KMS](service-coverage/kms.md)                            | 32    | 0       | 0       | 0             | 7            |
| [Secrets Manager](service-coverage/secretsmanager.md)     | 21    | 4       | 0       | 3             | 4            |
| [Aurora and RDS](service-coverage/rds.md)                 | 72    | 3       | 0       | 14            | 4            |
| [Lightsail](service-coverage/lightsail.md)                | 58    | 5       | 3       | 5             | 4            |
| [Amplify](service-coverage/amplify.md)                    | 23    | 3       | 0       | 0             | 2            |
| [Amazon Bedrock](service-coverage/bedrock.md)             | 41    | 1       | 18      | 1             | 16           |
| [Amazon Bedrock AgentCore](service-coverage/agentcore.md) | 26    | 1       | 16      | 1             | 7            |

<!-- coverage:end -->

The numbers count console areas: a side navigation item, page, tab, action or setting.

## Status

| Status        | Meaning                                                                           |
| ------------- | --------------------------------------------------------------------------------- |
| Built         | Works in Playground                                                               |
| Partial       | Works, with something left out. The notes say what                                |
| Missing       | Not built yet                                                                     |
| Not supported | Cannot be built, because the emulator does not implement it                       |
| Out of scope  | Left out on purpose, such as billing, marketing pages and links to other websites |

## Emulator support

The service pages also show whether AWS Emulator supports each area.

| Value      | Meaning                                                           |
| ---------- | ----------------------------------------------------------------- |
| Works      | The emulator supports it                                          |
| Partial    | The emulator supports some of it, or behaves differently from AWS |
| Stub (501) | The emulator answers "not implemented"                            |
| Unverified | Not tested yet                                                    |
| -          | The area needs nothing from the emulator                          |
