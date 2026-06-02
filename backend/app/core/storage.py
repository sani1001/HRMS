import io
from minio import Minio
from minio.error import S3Error
from app.core.config import settings

_client: Minio | None = None
_bucket_ready: bool = False


def get_minio() -> Minio:
    global _client
    if _client is None:
        _client = Minio(
            settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=False,
        )
    return _client


def ensure_bucket() -> None:
    global _bucket_ready
    if _bucket_ready:
        return
    client = get_minio()
    bucket = settings.MINIO_BUCKET
    if not client.bucket_exists(bucket):
        client.make_bucket(bucket)
    # Always set public-read policy — handles buckets created before this code existed
    policy = f'''{{
        "Version":"2012-10-17",
        "Statement":[{{
            "Effect":"Allow",
            "Principal":{{"AWS":["*"]}},
            "Action":["s3:GetObject"],
            "Resource":["arn:aws:s3:::{bucket}/*"]
        }}]
    }}'''
    client.set_bucket_policy(bucket, policy)
    _bucket_ready = True


def delete_file(object_name: str) -> None:
    ensure_bucket()
    client = get_minio()
    try:
        client.remove_object(settings.MINIO_BUCKET, object_name)
    except S3Error:
        pass


def upload_file(object_name: str, data: bytes, content_type: str) -> str:
    ensure_bucket()
    client = get_minio()
    bucket = settings.MINIO_BUCKET
    client.put_object(
        bucket,
        object_name,
        io.BytesIO(data),
        length=len(data),
        content_type=content_type,
    )
    return f"/minio/{bucket}/{object_name}"
