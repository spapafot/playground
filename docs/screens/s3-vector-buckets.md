# Amazon S3: vector buckets

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                    | Playground path                               | API                                                         |
| ------------------------- | --------------------------------------------- | ----------------------------------------------------------- |
| Vector buckets            | `/s3/vector-buckets`                          | ListVectorBuckets                                           |
| Create vector bucket      | `/s3/vector-buckets/create`                   | CreateVectorBucket                                          |
| Vector bucket page        | `/s3/vector-buckets/<bucket>`                 | GetVectorBucket, ListIndexes, policy, tags                  |
| Edit vector bucket policy | `/s3/vector-buckets/<bucket>/policy/edit`     | PutVectorBucketPolicy                                       |
| Create vector index       | `/s3/vector-buckets/<bucket>/create-index`    | CreateIndex                                                 |
| Vector index page         | `/s3/vector-buckets/<bucket>/indexes/<index>` | GetIndex, ListVectors, GetVectors, PutVectors, QueryVectors |

- **List:** columns "Name", "AWS Region", "Creation date". Buttons "Copy ARN", "Delete" and the primary "Create vector bucket".
- **Create vector bucket:** "General configuration" (Vector bucket name), "Encryption" and "Tags - optional".
- **Vector bucket page:** tabs "Vector indexes", "Properties" (overview, encryption, tags) and "Permissions" (Vector bucket policy).
- **Create vector index:** name, "Dimension", "Distance metric" (Cosine, Euclidean), "Non-filterable metadata keys - optional", "Encryption" and tags.
- **Vector index page:** tabs "Vectors" (key and metadata, "Load more", "Put vector", "Delete"; a key opens the vector), "Query" and "Properties". The real console leaves vectors to the CLI and the SDKs; Playground adds both tabs.
- **Query** compares with a stored vector, by key, or with typed numbers. It takes the number of results and a metadata filter as JSON. The results show the distance, nearest first.

## Emulator behaviour

- A vector with the wrong number of values, or a zero vector with the cosine metric, answers 400.
- A filter on a non-filterable key answers 400 "Invalid filter".
- A vector put without metadata comes back with an empty object.
- KMS keys are taken as key ARNs only.
- Deleting a vector bucket with indexes answers 409. Deleting an index with vectors works.
