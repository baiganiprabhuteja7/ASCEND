from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, ConfigDict


def strip_whitespace(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


TrimmedStr = Annotated[str, BeforeValidator(strip_whitespace)]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Any = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
