from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import StaticPool, create_engine, event, select
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings, get_settings
from app.core.database import Base, get_db
from app.main import create_app
from app.models.activity import ActivityRecord
from tests.conftest import TEST_JWT_SECRET
from tests.test_security import make_hs256_token


@pytest.fixture
def profile_client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def register_pg_compat_functions(dbapi_connection, _record):
        dbapi_connection.create_function("btrim", 1, lambda s: s.strip() if s is not None else None)
        dbapi_connection.create_function("char_length", 1, lambda s: len(s) if s is not None else None)

    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        with session_factory() as db:
            yield db

    settings = Settings(
        app_env="test",
        cors_origins="http://localhost:3000",
        supabase_jwt_secret=TEST_JWT_SECRET,
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield client, session_factory

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_profile_initializes_and_persists_partial_onboarding(profile_client):
    client, _ = profile_client
    user_id = str(uuid4())
    token = make_hs256_token(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    unauth = client.get("/api/v1/profile")
    assert unauth.status_code == 401

    created = client.get("/api/v1/profile", headers=headers)
    assert created.status_code == 200
    body = created.json()
    assert body["id"] == user_id
    assert body["onboarding_completed"] is False
    assert body["onboarding_step"] == 1
    assert body["learning_interests"] == []

    # Partial update simulates saving step 2 before a page refresh
    partial = client.patch(
        "/api/v1/profile",
        headers=headers,
        json={
            "full_name": "  Avery Builder  ",
            "timezone": "America/New_York",
            "learning_interests": ["Python", "python", "  System Design  "],
            "onboarding_step": 3,
        },
    )
    assert partial.status_code == 200
    partial_body = partial.json()
    assert partial_body["full_name"] == "Avery Builder"
    assert partial_body["timezone"] == "America/New_York"
    assert partial_body["learning_interests"] == ["Python", "System Design"]
    assert partial_body["onboarding_step"] == 3
    assert partial_body["onboarding_completed"] is False

    # Re-fetch verifies persistence across sessions/refreshes
    reloaded = client.get("/api/v1/profile", headers=headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["onboarding_step"] == 3
    assert reloaded.json()["learning_interests"] == ["Python", "System Design"]


def test_onboarding_completion_allows_skipping_optional_fields_and_logs_activity(profile_client):
    client, session_factory = profile_client
    user_id = str(uuid4())
    headers = {"Authorization": f"Bearer {make_hs256_token(user_id)}"}

    completed = client.post(
        "/api/v1/profile/onboarding",
        headers=headers,
        json={
            "full_name": "Jordan Learner",
            "timezone": "UTC",
            "default_weekly_hours": 6,
            "preferred_learning_style": "hands_on",
            "theme": "light",
        },
    )
    assert completed.status_code == 200
    data = completed.json()
    assert data["onboarding_completed"] is True
    assert data["onboarding_step"] == 4
    assert data["learning_interests"] == []
    assert data["growth_objectives"] == ""
    assert data["theme"] == "light"

    with session_factory() as db:
        events = list(
            db.scalars(
                select(ActivityRecord).where(ActivityRecord.user_id == user_id)
            ).all()
        )
        assert len(events) == 1
        assert events[0].event_type == "onboarding_completed"


def test_profile_validation_and_cross_user_isolation(profile_client):
    client, _ = profile_client
    user_a = str(uuid4())
    user_b = str(uuid4())

    headers_a = {"Authorization": f"Bearer {make_hs256_token(user_a)}"}
    headers_b = {"Authorization": f"Bearer {make_hs256_token(user_b)}"}

    assert client.get("/api/v1/profile", headers=headers_a).status_code == 200
    assert client.get("/api/v1/profile", headers=headers_b).status_code == 200

    # Cross-user lookup must return 404
    cross_lookup = client.get(f"/api/v1/profile/{user_a}", headers=headers_b)
    assert cross_lookup.status_code == 404

    own_lookup = client.get(f"/api/v1/profile/{user_a}", headers=headers_a)
    assert own_lookup.status_code == 200

    # Invalid timezone & whitespace-only full_name rejected
    bad_tz = client.patch(
        "/api/v1/profile",
        headers=headers_a,
        json={"timezone": "Mars/Olympus"},
    )
    assert bad_tz.status_code == 422

    blank_name = client.patch(
        "/api/v1/profile",
        headers=headers_a,
        json={"full_name": "   "},
    )
    assert blank_name.status_code == 422
