import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app

TEST_JWT_SECRET = "test-only-hs256-secret-that-is-32-bytes-long!"


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        app_env="test",
        database_url="",
        cors_origins="http://localhost:3000,http://127.0.0.1:3000",
        supabase_jwt_secret=TEST_JWT_SECRET,
        supabase_jwt_audience="authenticated",
    )


@pytest.fixture
def client(test_settings: Settings):
    app = create_app(test_settings)
    app.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
