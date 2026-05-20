import io
from minio import Minio
from minio.error import S3Error
from app.core.config import settings

_client: Minio | None = None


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
    client = get_minio()
    bucket = settings.MINIO_BUCKET
    if not client.bucket_exists(bucket):
        client.make_bucket(bucket)
        # Make bucket publicly readable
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
    return f"{settings.MINIO_PUBLIC_URL}/{bucket}/{object_name}"
