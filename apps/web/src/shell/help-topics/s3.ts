import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html',
  topics: {
    buckets: `
      A bucket is a container for objects. Its name is part of the address of every object in it. A
      bucket belongs to one account and one Region.
    `,
    'General purpose buckets': `
      General purpose buckets fit most uses. They hold objects of every storage class except S3
      Express One Zone, and most of these classes store the data in several Availability Zones.
    `,
    'Directory buckets': `
      Directory buckets hold objects of the S3 Express One Zone class in one zone, for the lowest
      latency. They organize objects in real directories.

      The name ends with the zone and --x-s3.
    `,
    'Bucket type': `
      General purpose buckets fit most uses and offer almost every storage class. Directory buckets
      store objects in one zone for the lowest latency. The type cannot be changed later.
    `,
    'Bucket name': `
      The name is part of the address of the bucket, so it follows the rules of host names: 3 to 63
      lowercase letters, numbers, dots and hyphens.

      Bucket names are unique across all AWS accounts. A name cannot be changed.
    `,
    'Create bucket': `
      Choose a name and the settings of the bucket. Most settings can be changed later. The name,
      the Region and the bucket type cannot.
    `,
    'Object Ownership': `
      Decides who owns the objects that other accounts write to this bucket, and whether access
      control lists (ACLs) have an effect.

      With ACLs disabled, which is recommended, the bucket owner owns every object, and only
      policies control access.
    `,
    'Block Public Access': `
      Four settings that keep a bucket and its objects from becoming public, whatever its policy or
      its ACLs say. Leave them on unless you really want everyone to read the objects, for example
      for a public website.
    `,
    'Bucket Versioning': `
      With versioning a bucket keeps every version of an object. You can get back an object that was
      overwritten or deleted. A delete only adds a delete marker.

      Versioning can be suspended but not removed again. Each stored version costs storage.
    `,
    'Default encryption': `
      S3 encrypts every new object. This setting chooses the kind of encryption that an upload gets
      when it does not ask for one itself.
    `,
    'Encryption type': `
      SSE-S3 uses keys that Amazon S3 manages. SSE-KMS uses an AWS KMS key, so you control who may
      use it and can audit its use. DSSE-KMS adds a second layer of encryption with a KMS key.
    `,
    'Server-side encryption': `
      Amazon S3 encrypts an object when it stores it, and decrypts it when someone who has access
      reads it. Applications see no difference.
    `,
    'Server-side encryption settings': `
      Use the default encryption of the bucket, or choose another kind for these objects: keys of
      Amazon S3 (SSE-S3) or an AWS KMS key (SSE-KMS or DSSE-KMS).
    `,
    'Blocked encryption types': `
      The bucket refuses uploads that use one of these kinds of encryption. Use it to keep out
      objects with customer-provided keys (SSE-C), which nobody can read without that key.
    `,
    'Object Lock': `
      Object Lock stores objects so that they cannot be deleted or overwritten for a fixed time or
      until a legal hold is removed. It needs versioning.

      In governance mode, users with a special permission can still delete a locked version. In
      compliance mode nobody can, not even the root user.
    `,
    objects: `
      Objects are the files in the bucket with their metadata. The key is the full name of an
      object. S3 has no real folders: the console shows the parts of a key between slashes as
      folders.
    `,
    'Create folder': `
      A folder is an empty object whose key ends with a slash. It lets you group objects by a common
      prefix.
    `,
    'uploading objects': `
      Add files or folders, then choose their storage class, encryption, tags and metadata. An
      object with the same key is overwritten. In a bucket with versioning, the old version is kept.
    `,
    'the upload destination': `
      The bucket and the prefix that receive the files. The details show the settings of the bucket
      that matter for an upload: versioning, default encryption and Object Lock.
    `,
    'Calculate total size': `
      Counts the objects that you chose and adds up their sizes. For folders, S3 lists every object
      under the prefix, which can take a while.
    `,
    'Storage class': `
      The storage class sets the price, the availability and the access time of an object. S3
      Standard fits data in frequent use. The Infrequent Access classes cost less to store and more
      to read. The Glacier classes are for archives.

      S3 Intelligent-Tiering moves objects between tiers by how often they are used.
    `,
    'user-defined tags': `
      Up to 10 keys with values on an object. Lifecycle rules, replication rules, metrics filters
      and IAM policies can select objects by their tags.
    `,
    'Bucket policies': `
      A bucket policy is a JSON document that says who may do what with the bucket and its objects.
      Use it to give other accounts or services access, or to require conditions such as HTTPS.
    `,
    'Edit bucket policy': `
      A bucket policy is a JSON document that says who may do what with the bucket and its objects.
      Use it to give other accounts or services access, or to require conditions such as HTTPS.

      Block Public Access refuses a policy that would make the bucket public.
    `,
    ACLs: `
      Access control lists give other accounts or everyone basic read and write access. They are an
      old mechanism: AWS recommends to turn them off and to use policies.
    `,
    CORS: `
      Browsers let a page read an answer from another domain only when that domain allows it. The
      CORS configuration names the origins, methods and headers that web pages may use with this
      bucket.
    `,
    'Event notifications': `
      The bucket can send a message to an SNS topic, an SQS queue or a Lambda function when
      something happens to an object, for example when it is created or deleted. The destination
      needs a policy that allows S3 to use it.
    `,
    'Lifecycle rules': `
      A lifecycle rule moves objects to cheaper storage classes or deletes them after a number of
      days. A rule can apply to the whole bucket or to the objects with a prefix, some tags or a
      certain size.
    `,
    'Replication rules': `
      Replication copies new objects to other buckets, in the same or another Region or account.
      Both buckets need versioning, and S3 needs an IAM role that may read the source and write to
      the destination.
    `,
    'Inventory configurations': `
      S3 Inventory writes a list of the objects in this bucket, with their properties, to another
      bucket every day or every week. It replaces listing a large bucket object by object.
    `,
    'Intelligent-Tiering Archive configurations': `
      Objects in S3 Intelligent-Tiering can move to an archive tier when nobody reads them for a
      number of days. An archived object has to be restored before you can read it.
    `,
    'Request metrics filters': `
      S3 sends request metrics, such as the number of requests, errors and latency, to CloudWatch
      for the objects that a filter selects by prefix, tags or access point.
    `,
    'Storage Class Analysis': `
      S3 watches how often the objects of a prefix are read, and recommends when to move them to S3
      Standard-Infrequent Access. The results can be exported to a bucket every day.
    `,
    'S3 Metadata': `
      S3 can keep tables with the metadata of the objects in this bucket, which you can query with
      SQL tools. The journal table records changes. The live inventory table lists all objects and
      their versions.
    `,
    'Journal tables': `
      The journal table records every change of an object in this bucket, such as an upload, a
      delete or new metadata. You can expire old records to limit its size.
    `,
    'Live inventory tables': `
      The live inventory table lists every object of the bucket and all versions, with their
      metadata. S3 fills it with the existing objects first and then keeps it up to date.
    `,
    'Access Points': `
      An access point is a named address for a bucket or another data source, with its own policy
      and network settings. It lets each application have its own rules, instead of one long bucket
      policy.
    `,
    'Access points for directory buckets': `
      An access point is a named address for a directory bucket, with its own policy and network
      settings. It can also limit access to certain prefixes and operations.
    `,
    'Batch Operations jobs': `
      A job runs one action, such as copy, tag, restore or a Lambda function, on a long list of
      objects. The list comes from an inventory report, a CSV file or a filter.

      A job needs an IAM role and writes a completion report if you ask for it.
    `,
    'Delete bucket': `
      Only an empty bucket can be deleted. A bucket that is gone cannot be restored, and another
      account can then take its name.
    `,
    'Empty bucket': `
      Deletes every object in the bucket, including all versions and delete markers. This cannot be
      undone. For a large bucket, a lifecycle rule that expires the objects does the same without a
      long run.
    `,
    'Delete objects': `
      Deletes the objects that you chose, and everything under the folders you chose. In a bucket
      with versioning S3 adds delete markers, so the objects can be restored.
    `,
    'Delete objects?': `
      Adds a delete marker to each object. The objects no longer show up, but their versions stay.
      Remove the marker to get an object back.
    `,
    'Permanently delete objects?': `
      Deletes the versions or objects for good. This cannot be undone.
    `,
    Copy: `
      Copies the objects to another bucket or prefix. The copies get new settings for encryption,
      storage class and metadata if you choose them. An object with the same key at the destination
      is overwritten.
    `,
    Move: `
      Copies the objects to another bucket or prefix and deletes the originals afterwards. An object
      with the same key at the destination is overwritten.
    `,
    'Edit metadata': `
      Metadata are names and values that travel with the object as HTTP headers, for example
      Content-Type. S3 cannot change them in place: it writes a new copy of the object over the old
      one.
    `,
    'Edit server-side encryption': `
      Encrypts the objects again with the kind of encryption that you choose. S3 writes a new copy
      of each object over the old one.
    `,
    'Edit tags': `
      Adds tags to the objects you chose or replaces the ones they have. An object can have up to 10
      tags.
    `,
    'Edit storage class': `
      Moves the objects to another storage class. S3 writes a new copy of each object over the old
      one. For many objects, a lifecycle rule is easier.
    `,
    'Make public': `
      Gives everyone read access with an ACL. It works only when ACLs are enabled on the bucket and
      Block Public Access allows it.
    `,
    'Initiate restore': `
      Objects in the archive storage classes have to be restored before they can be read. S3 makes a
      temporary copy that stays for the number of days you choose. A faster retrieval tier costs
      more.
    `,
    'Edit legal hold': `
      A legal hold keeps this version from being deleted or overwritten until someone removes the
      hold. It has no end date and works next to a retention period.
    `,
    'Edit retention': `
      The retention period keeps this version from being deleted or overwritten until a date. In
      governance mode, users with a special permission can still remove the lock. In compliance mode
      nobody can shorten it.
    `,
    'Edit access control list (ACL)': `
      Gives other accounts or everyone access to this one object. ACLs have an effect only when they
      are enabled in the Object Ownership of the bucket.
    `,
    'Rename object': `
      Gives the object another key without copying its data. Only directory buckets support it.
    `,
  },
};
