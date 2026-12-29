"""Application configuration loaded from environment variables."""
from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Database
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "ielts_ai_mastery"

    # Auth
    academic_publisher_email: str = ""
    app_env: str = "development"  # production | prod refuses the default JWT secret
    jwt_secret: str = "dev-insecure-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 10080  # 7 days

    # AI
    ai_provider: str = "openai"  # openai | anthropic | ollama
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.1"

    # OCR (scanned/image PDF fallback via pytesseract + Pillow).
    ocr_enabled: bool = True
    ocr_dpi: int = 200
    ocr_min_chars_per_page: int = 80
    ocr_language: str = "eng"
    ocr_max_pages: int = 0  # 0 => use max_pdf_pages, never "unlimited"

    @field_validator("ocr_max_pages", mode="before")
    @classmethod
    def _empty_max_pages_is_zero(cls, v):
        # OCR_MAX_PAGES= (empty string) uses the hard page cap.
        if v is None or (isinstance(v, str) and not v.strip()):
            return 0
        return v

    @field_validator("ocr_enabled", mode="before")
    @classmethod
    def _coerce_ocr_enabled(cls, v):
        if isinstance(v, str):
            return v.strip().lower() in {"1", "true", "yes", "on"}
        return v

    # Temp dir for transient parsing only (never permanent storage).
    upload_dir: str = "./storage/tmp"

    # Amazon S3 (primary store for original/binary files).
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    aws_region: str = "eu-central-1"
    aws_s3_bucket: str = ""
    # Ignored for downloads. Unsigned stable URLs are not returned to clients.
    aws_s3_public_base_url: str = ""
    s3_presign_expiry: int = 3600  # seconds

    # Abuse caps. Registration stays open; these keep one account from draining
    # the shared AI key and object store. Override with env vars if needed.
    # A full coursebook PDF (for example Oxford Word Skills) is often
    # 60–160 MB. 200 MB still sits under the per-user storage cap.
    max_upload_bytes: int = 200 * 1024 * 1024
    max_paste_chars: int = 500_000
    max_pdf_pages: int = 80
    max_url_bytes: int = 1_500_000
    max_page_chars: int = 200_000
    max_concurrent_jobs: int = 2
    job_timeout_seconds: int = 15 * 60
    max_sources_per_user: int = 200
    max_storage_bytes_per_user: int = 500 * 1024 * 1024
    max_active_jobs_per_user: int = 3
    max_ai_calls_per_day: int = 40
    rate_register_per_hour: int = 8
    rate_login_per_hour: int = 20
    rate_import_per_hour: int = 30

    # URL prefix when the reverse proxy forwards /api/* without stripping (Dokploy).
    # Local dev: leave empty. Production: API_ROOT_PREFIX=/api
    api_root_prefix: str = ""

    # CORS
    cors_origins: str = "http://localhost:3000"

    @property
    def api_prefix(self) -> str:
        p = self.api_root_prefix.strip().rstrip("/")
        if not p:
            return ""
        return p if p.startswith("/") else f"/{p}"

    @property
    def cors_origins_list(self) -> list[str]:
        # Browsers send Origin without a trailing slash; normalize env values.
        origins: list[str] = []
        for o in self.cors_origins.split(","):
            o = o.strip().rstrip("/")
            if o:
                origins.append(o)
        return origins

    @property
    def s3_enabled(self) -> bool:
        return bool(self.aws_access_key_id and self.aws_secret_access_key and self.aws_s3_bucket)

    @property
    def local_dev(self) -> bool:
        from security_policy import is_local_context

        return is_local_context(
            app_env=self.app_env,
            api_prefix=self.api_prefix,
            cors_origins=self.cors_origins_list,
        )

    @property
    def allow_local_storage(self) -> bool:
        return self.local_dev

    @property
    def trust_proxy(self) -> bool:
        return not self.local_dev

    def effective_page_cap(self) -> int:
        hard = max(1, int(self.max_pdf_pages))
        soft = int(self.ocr_max_pages or 0)
        if soft > 0:
            return max(1, min(soft, hard))
        return hard


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
