# Optional AWS storage

The storage.yaml template defines a private bucket with encryption, required TLS, origin-restricted browser uploads and expiration of staged objects. Deploying it incurs account-specific charges and requires the owner's approval.

The application role needs s3:GetObject and s3:PutObject on users/*/blobs/* and staging/users/*, s3:DeleteObject on staging/users/*, and optionally s3:PutObject on document-jobs/*. The offline maintenance role additionally needs s3:ListBucket on the users/ prefix and s3:DeleteObject on unreferenced blobs. Grant roles only the ARN of this installation's bucket. PostgreSQL registrations determine object ownership before a download or a signature is issued.

Set STORAGE_PROVIDER=s3, AWS_REGION, AWS_S3_BUCKET and the exact FRONTEND_ORIGIN. Use temporary role credentials. To enable the optional worker, set S3_DOCUMENT_EVENTS=true, configure the event filter and handler described in [operations](../../docs/operations.md), and provide the worker with database connectivity. The default local processor can recover jobs if event delivery fails. The bucket is retained when its stack is removed. Review backups and retained data before any manual deletion.
