from dataclasses import dataclass
from functools import lru_cache
from typing import Any
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError, PyJWKClient

from app.core.config import Settings, get_settings

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified user identity extracted exclusively from a validated JWT."""

    id: str
    email: str | None = None
    role: str = "authenticated"
    full_name: str | None = None


@lru_cache(maxsize=4)
def get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True)


def verify_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    """Validate a Supabase Auth JWT via JWKS or configured HS256 secret."""
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    try:
        header = jwt.get_unverified_header(token)
    except InvalidTokenError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        ) from error

    algorithm = str(header.get("alg", ""))
    if not algorithm or algorithm.lower() == "none":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unsupported token algorithm",
        )

    decode_options = {"require": ["sub", "exp"]}
    decode_kwargs: dict[str, Any] = {
        "audience": settings.supabase_jwt_audience,
        "options": decode_options,
    }
    if settings.resolved_jwt_issuer:
        decode_kwargs["issuer"] = settings.resolved_jwt_issuer

    has_hs_secret = bool(settings.supabase_jwt_secret.strip())
    jwks_url = settings.resolved_jwks_url
    if not has_hs_secret and not jwks_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="JWT verification is not configured",
        )

    try:
        if algorithm == "HS256":
            if not has_hs_secret:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Unsupported token algorithm",
                )
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret.strip(),
                algorithms=["HS256"],
                **decode_kwargs,
            )
        elif algorithm in {"RS256", "ES256"}:
            if not jwks_url:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Unsupported token algorithm",
                )
            signing_key = get_jwk_client(jwks_url).get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[algorithm],
                **decode_kwargs,
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unsupported token algorithm",
            )
    except HTTPException:
        raise
    except InvalidTokenError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        ) from error

    subject = str(payload.get("sub", ""))
    try:
        normalized_uid = str(UUID(subject))
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject",
        ) from error

    user_meta = payload.get("user_metadata")
    full_name = user_meta.get("full_name") if isinstance(user_meta, dict) else None
    return AuthenticatedUser(
        id=normalized_uid,
        email=payload.get("email"),
        role=str(payload.get("role", "authenticated")),
        full_name=str(full_name) if isinstance(full_name, str) else None,
    )


def verify_bff_secret(request: Request, settings: Settings) -> None:
    """Optionally require a shared proxy secret when BFF_SHARED_SECRET is configured."""
    expected = settings.bff_shared_secret.strip()
    if not expected:
        return
    provided = request.headers.get("x-bff-secret", "")
    if provided != expected:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden proxy request",
        )


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """FastAPI dependency enforcing valid BFF origin/secret and verified JWT."""
    verify_bff_secret(request, settings)
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return verify_supabase_jwt(credentials.credentials, settings)
