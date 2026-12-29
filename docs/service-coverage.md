# Service coverage

What Playground has built of each service's AWS console, and what is missing. Checked against AWS Emulator 1.0.1502. Each service links to a page that lists its console areas one by one.

<!-- coverage:start -->

| Service                                                   | Built | Partial | Missing | Not supported | Out of scope |
| --------------------------------------------------------- | ----- | ------- | ------- | ------------- | ------------ |
| [Shell and Console Home](service-coverage/shell.md)       | 24    | 0       | 0       | 0             | 10           |
| [S3](service-coverage/s3.md)                              | 55    | 5       | 0       | 1             | 2            |
| [SQS](service-coverage/sqs.md)                            | 28    | 0       | 0       | 0             | 0            |
| [DynamoDB](service-coverage/dynamodb.md)                  | 43    | 2       | 0       | 0             | 6            |
| [SNS](service-coverage/sns.md)                            | 38    | 2       | 0       | 0             | 0            |
| [EventBridge](service-coverage/eventbridge.md)            | 48    | 2       | 0       | 2             | 4            |
| [Kinesis](service-coverage/kinesis.md)                    | 0     | 0       | 0       | 0             | 0            |
| [Amazon Data Firehose](service-coverage/firehose.md)      | 0     | 0       | 0       | 0             | 0            |
| [IAM](service-coverage/iam.md)                            | 51    | 3       | 0       | 4             | 3            |
| [CloudWatch](service-coverage/cloudwatch.md)              | 71    | 3       | 0       | 2             | 12           |
| [Lambda](service-coverage/lambda.md)                      | 60    | 1       | 0       | 1             | 5            |
| [API Gateway](service-coverage/apigateway.md)             | 46    | 2       | 0       | 0             | 1            |
| [EC2](service-coverage/ec2.md)                            | 188   | 5       | 0       | 11            | 35           |
| [VPC](service-coverage/vpc.md)                            | 99    | 1       | 0       | 17            | 24           |
| [Route 53](service-coverage/route53.md)                   | 0     | 0       | 0       | 0             | 0            |
| [CloudFront](service-coverage/cloudfront.md)              | 0     | 0       | 0       | 0             | 0            |
| [ECS](service-coverage/ecs.md)                            | 44    | 1       | 0       | 3             | 5            |
| [ECR](service-coverage/ecr.md)                            | 30    | 0       | 0       | 0             | 2            |
| [Cognito](service-coverage/cognito.md)                    | 91    | 1       | 0       | 2             | 6            |
| [Certificate Manager](service-coverage/acm.md)            | 19    | 0       | 0       | 0             | 7            |
| [WAF](service-coverage/waf.md)                            | 64    | 1       | 0       | 0             | 22           |
| [KMS](service-coverage/kms.md)                            | 32    | 0       | 0       | 0             | 7            |
| [Secrets Manager](service-coverage/secretsmanager.md)     | 23    | 4       | 0       | 5             | 4            |
| [Aurora and RDS](service-coverage/rds.md)                 | 73    | 3       | 0       | 13            | 4            |
| [Lightsail](service-coverage/lightsail.md)                | 66    | 4       | 0       | 5             | 4            |
| [Amplify](service-coverage/amplify.md)                    | 23    | 3       | 0       | 0             | 2            |
| [Amazon Bedrock](service-coverage/bedrock.md)             | 72    | 3       | 0       | 18            | 17           |
| [Amazon Bedrock AgentCore](service-coverage/agentcore.md) | 67    | 0       | 0       | 18            | 32           |
| [Parameter Store](service-coverage/ssm.md)                | 28    | 0       | 0       | 2             | 4            |
| [Step Functions](service-coverage/stepfunctions.md)       | 35    | 0       | 0       | 0             | 12           |
| [CloudFormation](service-coverage/cloudformation.md)      | 39    | 0       | 0       | 0             | 21           |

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
