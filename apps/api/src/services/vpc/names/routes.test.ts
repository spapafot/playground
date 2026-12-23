import {
  CreateTagsCommand,
  DeleteTagsCommand,
  DescribeTagsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createNamesRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0abc';

function putName(resourceId: string, name: string) {
  return callRoutes(createNamesRoutes(createTestContext()), `/${resourceId}`, 'PUT', { name });
}

describe('names', () => {
  beforeEach(() => {
    ec2Mock.reset();
    ec2Mock.on(CreateTagsCommand).resolves({});
    ec2Mock.on(DeleteTagsCommand).resolves({});
  });

  it('should set the Name tag and send no other tag', async () => {
    const response = await putName(VPC_ID, ' new-name ');

    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(CreateTagsCommand)[0]?.args[0].input).toEqual({
      Resources: [VPC_ID],
      Tags: [{ Key: 'Name', Value: 'new-name' }],
    });
    expect(ec2Mock.commandCalls(DescribeTagsCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(DeleteTagsCommand)).toHaveLength(0);
  });

  it('should remove the Name tag alone when the name is empty', async () => {
    const response = await putName('tgw-attach-0abc', '');

    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteTagsCommand)[0]?.args[0].input).toEqual({
      Resources: ['tgw-attach-0abc'],
      Tags: [{ Key: 'Name' }],
    });
    expect(ec2Mock.commandCalls(CreateTagsCommand)).toHaveLength(0);
  });

  it('should refuse a name that is too long and a value that is no resource ID', async () => {
    const tooLong = await putName(VPC_ID, 'a'.repeat(257));
    const noId = await putName('Name', 'new-name');

    expect([tooLong.status, noId.status]).toEqual([400, 400]);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});
