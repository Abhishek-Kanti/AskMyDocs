from typing import Optional
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, description="User question about uploaded documents")
    top_k: int = Field(default=3, ge=1, le=10, description="Number of chunks to retrieve")


class SourceReference(BaseModel):
    document_name: str
    page_number: Optional[int] = None
    document_id: Optional[str] = None


class ChatResponse(BaseModel):
    answer: str
    sources: list[SourceReference]
