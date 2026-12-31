from pydantic import BaseModel, Field

from app.schemas.common import TrimmedStr


def test_health_endpoint_returns_structured_status(client):
    response = client.get("/api/v1/health", headers={"Origin": "http://localhost:3000"})

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "ASCEND API"
    assert body["environment"] == "test"
    assert body["database"] == "unconfigured"
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "x-request-id" in response.headers


def test_trimmed_str_strips_whitespace_before_validation():
    class SamplePayload(BaseModel):
        title: TrimmedStr = Field(min_length=3)

    valid = SamplePayload(title="  Learn Python  ")
    assert valid.title == "Learn Python"

    try:
        SamplePayload(title="   ")
    except Exception as exc:
        assert "at least 3 characters" in str(exc)
    else:
        raise AssertionError("Whitespace-only string should fail min_length=3")
