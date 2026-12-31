from typing import Annotated, Any, Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, ConfigDict

T = TypeVar("T")


def strip_whitespace(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


def validate_uuid_str(value: object) -> str:
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, str):
        return str(UUID(value.strip()))
    raise ValueError("Invalid UUID identifier")


TrimmedStr = Annotated[str, BeforeValidator(strip_whitespace)]
UUIDStr = Annotated[str, BeforeValidator(validate_uuid_str)]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Any = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
