# Amazon S3: vector buckets

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                    | Playground path                               | API                                                                                      |
| ------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Vector buckets            | `/s3/vector-buckets`                          | ListVectorBuckets                                                                        |
| Create vector bucket      | `/s3/vector-buckets/create`                   | CreateVectorBucket                                                                       |
| Vector bucket page        | `/s3/vector-buckets/<bucket>`                 | GetVectorBucket, ListIndexes, policy, tags, Get/PutVectorBucketLogging                   |
| Edit vector bucket policy | `/s3/vector-buckets/<bucket>/policy/edit`     | PutVectorBucketPolicy                                                                    |
| Create vector index       | `/s3/vector-buckets/<bucket>/create-index`    | CreateIndex                                                                              |
| Vector index page         | `/s3/vector-buckets/<bucket>/indexes/<index>` | GetIndex, ListVectors, GetVectors, PutVectors, QueryVectors, UpdateMetadataConfiguration |

- **List:** columns "Name", "AWS Region", "Creation date". Buttons "Copy ARN", "Delete" and the primary "Create vector bucket".
- **Create vector bucket:** "General configuration" (Vector bucket name), "Encryption" and "Tags - optional".
- **Vector bucket page:** tabs "Vector indexes", "Properties" (overview with "Default index mode", encryption, "Server access logging", tags) and "Permissions" (Vector bucket policy).
- **Server access logging:** the section shows "Server access logging" (Enabled or Disabled), "Destination" and "Source of date used in log object key format". "Edit" opens "Edit server access logging": "Disable" / "Enable", "Destination bucket" (a general purpose bucket), "Destination prefix - optional" and "Source of date used in log object key format" ("S3 event time" or "Log file delivery time"). The console uses a page with "Browse S3"; Playground uses a dialog with a bucket select. The same section is on table buckets.
- **Default index mode** is read-only. The console's "Enable enhanced index mode" only applies to classic indexes, which the emulator never creates.
- **Create vector index:** name, "Dimension", "Distance metric" (Cosine, Euclidean), "Non-filterable metadata keys - optional", "Full-text search - optional" (rows of "Metadata key" and "Language", "Add full-text search field"), "Encryption" and tags.
- **Full-text search fields** (index Properties tab): table "Metadata key", "Language", "Status" (Building, Active) with "Remove" and "Add field". "Add full-text search field" asks for "Metadata key" and "Language". The language list is "Language neutral" and the ten analyzer languages.
- **Vector index page:** tabs "Vectors" (key and metadata, "Load more", "Put vector", "Delete"; a key opens the vector), "Query" and "Properties". The real console leaves vectors to the CLI and the SDKs; Playground adds both tabs.
- **Query** compares with a stored vector, by key, or with typed numbers. It takes the number of results and a metadata filter as JSON. The results show the distance, nearest first. On an index with full-text search fields, "No query vector (full-text search only)" is a third choice, and "Full-text search field" (fields that are still building are disabled) and "Search text" add a text search. With a vector too, the query is hybrid. Text-only results have no distance.

## Emulator behaviour

- A vector with the wrong number of values, or a zero vector with the cosine metric, answers 400.
- A filter on a non-filterable key answers 400 "Invalid filter".
- A vector put without metadata comes back with an empty object.
- KMS keys are taken as key ARNs only.
- Deleting a vector bucket with indexes answers 409. Deleting an index with vectors works.
- New vector buckets and their indexes are in enhanced index mode. Setting the default mode to CLASSIC answers 400.
- Server access logging is stored, and a destination bucket that doesn't exist answers 400 "must be owned by the same account". No log objects are delivered.
- A full-text search field is BUILDING for a few seconds, then ACTIVE. A text query on a field that is still building, or on a key that isn't a full-text search field, answers 400. Adding a field that exists replaces its language, so the API refuses it first ("already exists"). Removing a missing one and removing one that is still building both succeed, where S3 refuses the last.
- Text-only queries return no distance. Hybrid queries return the vector distance.
- A query returns up to 100 results a page with a next token, as S3 does, for a top K of up to 10,000 (the AWS limit). The API reads every page.
- A deleted vector still takes a place in the top K: with top K 2 and the nearest vector deleted, a query returns one result.
