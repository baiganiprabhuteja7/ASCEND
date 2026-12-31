from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.database import set_rls_context
from app.core.logging import redact_headers, redact_sensitive_text
from app.main import create_app
from tests.conftest import TEST_JWT_SECRET


def make_hs256_token(
    user_id: str,
    *,
    secret: str = TEST_JWT_SECRET,
    expires_delta: timedelta = timedelta(minutes=15),
    audience: str = "authenticated",
) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "aud": audience,
        "role": "authenticated",
        "email": "user@example.com",
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def test_protected_endpoint_requires_valid_jwt(client):
    unauthenticated = client.get("/api/v1/auth/session-check")
    assert unauthenticated.status_code == 401
    assert unauthenticated.json()["error"]["code"] == "HTTP_401"
    assert unauthenticated.headers["cache-control"] == "no-store, private"

    user_id = str(uuid4())
    valid_token = make_hs256_token(user_id)
    authorized = client.get(
        "/api/v1/auth/session-check",
        headers={"Authorization": f"Bearer {valid_token}"},
    )
    assert authorized.status_code == 200
    assert authorized.json() == {
        "authenticated": True,
        "user_id": user_id,
        "role": "authenticated",
    }

    expired_token = make_hs256_token(user_id, expires_delta=timedelta(minutes=-5))
    expired = client.get(
        "/api/v1/auth/session-check",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired.status_code == 401

    tampered = client.get(
        "/api/v1/auth/session-check",
        headers={"Authorization": f"Bearer {make_hs256_token(user_id, secret='wrong-secret-01234567890123456789')}"},
    )
    assert tampered.status_code == 401


def test_bff_secret_and_untrusted_origin_enforcement():
    settings = Settings(
        app_env="test",
        cors_origins="http://localhost:3000",
        supabase_jwt_secret=TEST_JWT_SECRET,
        bff_shared_secret="internal-proxy-secret",
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    user_id = str(uuid4())
    token = make_hs256_token(user_id)

    with TestClient(app) as client:
        missing_secret = client.get(
            "/api/v1/auth/session-check",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert missing_secret.status_code == 403

        valid = client.get(
            "/api/v1/auth/session-check",
            headers={
                "Authorization": f"Bearer {token}",
                "X-BFF-Secret": "internal-proxy-secret",
            },
        )
        assert valid.status_code == 200

        blocked_origin = client.post(
            "/api/v1/health",
            headers={"Origin": "https://evil.example"},
        )
        assert blocked_origin.status_code == 403
        assert blocked_origin.json()["error"]["code"] == "UNTRUSTED_ORIGIN"


def test_logging_redacts_secrets_and_db_credentials():
    raw_dsn = "postgresql+psycopg://postgres:SuperSecretPass123@db.example.supabase.co:5432/postgres"
    assert "SuperSecretPass123" not in redact_sensitive_text(raw_dsn)
    assert "postgres:***@db.example.supabase.co" in redact_sensitive_text(raw_dsn)

    raw_auth = "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature"
    assert "eyJhbGciOiJIUzI1NiJ9" not in redact_sensitive_text(raw_auth)

    masked = redact_headers(
        {
            "Authorization": "Bearer secret",
            "Cookie": "sb=abc",
            "X-BFF-Secret": "proxy",
            "Accept": "application/json",
        }
    )
    assert masked["Authorization"] == "[REDACTED]"
    assert masked["Cookie"] == "[REDACTED]"
    assert masked["X-BFF-Secret"] == "[REDACTED]"
    assert masked["Accept"] == "application/json"


def test_set_rls_context_executes_role_and_subject_claim_on_postgres():
    executed: list[tuple[str, object]] = []

    class DummyDialect:
        name = "postgresql"

    class DummyBind:
        dialect = DummyDialect()

    class DummySession:
        bind = DummyBind()

        def execute(self, statement, params=None):
            executed.append((str(statement), params))

    uid = str(uuid4())
    set_rls_context(DummySession(), uid)

    assert len(executed) == 2
    assert executed[0][0] == "SET LOCAL ROLE authenticated"
    assert "set_config('request.jwt.claim.sub', :uid, true)" in executed[1][0]
    assert executed[1][1] == {"uid": uid}
