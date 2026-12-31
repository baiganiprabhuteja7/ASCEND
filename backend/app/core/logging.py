import json
import logging
import re
from datetime import datetime, timezone

SENSITIVE_HEADER_NAMES = frozenset(
    {
        "authorization",
        "cookie",
        "set-cookie",
        "x-bff-secret",
        "x-api-key",
        "apikey",
    }
)

_DB_CREDENTIALS_RE = re.compile(r"(postgres(?:ql)?(?:\+\w+)?://[^:\s]+:)([^@\s]+)(@)", re.IGNORECASE)
_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+", re.IGNORECASE)


def redact_sensitive_text(text: str) -> str:
    """Redact credentials, JWT tokens, and DB passwords from log messages."""
    redacted = _DB_CREDENTIALS_RE.sub(r"\1***\3", text)
    return _BEARER_RE.sub(r"\1[REDACTED]", redacted)


def redact_headers(headers: dict[str, str]) -> dict[str, str]:
    """Return a copy of HTTP headers with sensitive values masked."""
    return {
        key: ("[REDACTED]" if key.lower() in SENSITIVE_HEADER_NAMES else value)
        for key, value in headers.items()
    }


class StructuredJsonFormatter(logging.Formatter):
    """Emit structured JSON log records with automatic secret redaction."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_sensitive_text(record.getMessage()),
        }
        for extra_key in ("request_id", "method", "path", "status_code", "duration_ms"):
            if hasattr(record, extra_key):
                payload[extra_key] = getattr(record, extra_key)
        return json.dumps(payload, default=str)


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure root structured logger once without exposing sensitive data."""
    root_logger = logging.getLogger("ascend")
    root_logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    if not root_logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(StructuredJsonFormatter())
        root_logger.addHandler(handler)
    root_logger.propagate = False
    return root_logger
