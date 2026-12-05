"""
Document upload, listing, and deletion endpoints.
"""

from fastapi import APIRouter, File, HTTPException, UploadFile, status

from app.schemas.documents import (
    DeleteDocumentResponse,
    DocumentListResponse,
    DocumentResponse,
)
from app.services.ingestion_service import (
    delete_document,
    ingest_pdf,
    list_documents,
)

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.post(
    "/upload",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document_endpoint(file: UploadFile = File(...)):
    """Upload a PDF document and ingest it into ChromaDB."""
    filename = file.filename or ""
    content_type = (file.content_type or "").lower()

    if not filename.lower().endswith(".pdf") and content_type != "application/pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF (.pdf) files are supported.",
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    try:
        record = ingest_pdf(filename=filename, file_bytes=file_bytes)
        return record
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process PDF document: {exc}",
        ) from exc


@router.get("", response_model=DocumentListResponse)
def list_documents_endpoint():
    """List all uploaded and indexed documents."""
    return {"documents": list_documents()}


@router.delete("/{document_id}", response_model=DeleteDocumentResponse)
def delete_document_endpoint(document_id: str):
    """Delete an uploaded document and its ChromaDB vectors."""
    try:
        return delete_document(document_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.args[0] if exc.args else "Document not found.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete document: {exc}",
        ) from exc
