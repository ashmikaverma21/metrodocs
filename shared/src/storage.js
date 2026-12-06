// S3 file storage. Works with AWS S3 or any S3-compatible store (MinIO locally):
// set S3_ENDPOINT for MinIO, leave it empty for AWS.
// Keys are content-addressed (docs/<sha256>.<ext>), so the same file uploaded
// twice maps to the same object and can never be half-overwritten.
const { S3Client, PutObjectCommand, GetObjectCommand, HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

class Storage {
  constructor({ region, bucket, accessKeyId, secretAccessKey, endpoint, publicEndpoint }) {
    this.bucket = bucket;
    const make = (ep) => new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
      ...(ep ? { endpoint: ep, forcePathStyle: true } : {}), // MinIO needs path-style URLs
    });
    this.client = make(endpoint);
    // Inside Docker the services reach storage at http://minio:9000, but a browser
    // cannot; signed links are made against the address the browser can open.
    this.signer = publicEndpoint && publicEndpoint !== endpoint ? make(publicEndpoint) : this.client;
  }

  static fromEnv(config) {
    return new Storage({
      region: config.required('AWS_REGION'),
      bucket: config.required('S3_BUCKET'),
      accessKeyId: config.required('AWS_ACCESS_KEY_ID'),
      secretAccessKey: config.required('AWS_SECRET_ACCESS_KEY'),
      endpoint: config.optional('S3_ENDPOINT', '') || undefined,
      publicEndpoint: config.optional('S3_PUBLIC_ENDPOINT', '') || undefined,
    });
  }

  // Creates the bucket if it is missing (handy for local MinIO; a no-op on an existing AWS bucket).
  async ensureBucket(logger) {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (err) {
      const status = err.$metadata && err.$metadata.httpStatusCode;
      if (status !== 404 && err.name !== 'NotFound' && err.name !== 'NoSuchBucket') throw err;
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      if (logger) logger.info({ bucket: this.bucket }, 'Storage bucket created');
    }
  }

  async upload(key, body, contentType) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
    return key;
  }

  async download(key) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await res.Body.transformToByteArray());
  }

  // Short-lived link so the browser can open the original without the bucket being public.
  signedUrl(key, expiresInSeconds = 300) {
    return getSignedUrl(this.signer, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: expiresInSeconds });
  }
}

module.exports = { Storage };
