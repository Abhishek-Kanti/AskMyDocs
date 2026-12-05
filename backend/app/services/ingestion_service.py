"""
Document ingestion and lifecycle management service.

Combines PDF parsing, chunking, embedding generation, and ChromaDB storage,
and tracks uploaded documents in a lightweight local JSON registry.
"""

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import uuid

from app.services.chunker import split_documents
from app.services.document_parser import parse_pdf
from app.services.embeddings import generate_embeddings
from app.services.vector_store import (
    delete_document_chunks,
    get_documents_summary_from_chroma,
    store_chunks,
)

STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
REGISTRY_PATH = STORAGE_DIR / "documents.json"


def _load_registry() -> list[dict]:
    """Load saved document metadata records from backend/storage/documents.json."""
    if not REGISTRY_PATH.exists():
        return []

    try:
        data = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _save_registry(records: list[dict]) -> None:
    """Persist document metadata records to backend/storage/documents.json."""
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    REGISTRY_PATH.write_text(
        json.dumps(records, indent=2),
        encoding="utf-8",
    )


def _sanitize_filename(filename: str) -> str:
    """Keep only the base filename so uploaded paths cannot traverse directories."""
    clean_name = Path(filename or "document.pdf").name.strip()
    return clean_name or "document.pdf"


def ingest_pdf(filename: str, file_bytes: bytes) -> dict:
    """
    Save an uploaded PDF and run the full ingestion pipeline:
    parse PDF -> chunk text -> generate embeddings -> store in ChromaDB.
    """
    if not file_bytes:
        raise ValueError("Uploaded PDF file is empty.")

    safe_filename = _sanitize_filename(filename)
    document_id = uuid.uuid4().hex[:12]

    # Save inside a per-document folder so Path(saved_path).name stays the
    # original filename when parse_pdf records metadata["source"].
    doc_dir = UPLOADS_DIR / document_id
    doc_dir.mkdir(parents=True, exist_ok=True)
    saved_path = doc_dir / safe_filename
    saved_path.write_bytes(file_bytes)

    try:
        # Step 1: Parse the PDF into page-level Documents
        documents = parse_pdf(str(saved_path))
        if not documents:
            raise ValueError(
                "No extractable text was found in this PDF. "
                "Scanned or image-only PDFs are not supported yet."
            )

        # Step 2: Split pages into smaller chunks
        chunks = split_documents(documents)
        if not chunks:
            raise ValueError("Document could not be split into text chunks.")

        # Step 3: Generate embeddings for all chunks
        texts = [chunk.page_content for chunk in chunks]
        embeddings = generate_embeddings(texts)

        # Step 4: Store chunks and embeddings in ChromaDB
        chunk_count = store_chunks(
            chunks=chunks,
            embeddings=embeddings,
            document_id=document_id,
        )

        record = {
            "id": document_id,
            "filename": safe_filename,
            "status": "ready",
            "page_count": len(documents),
            "chunk_count": chunk_count,
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
        }

        records = _load_registry()
        records.insert(0, record)
        _save_registry(records)

        return record

    except Exception:
        # Clean up any partial file or vectors if ingestion fails
        delete_document_chunks(document_id)
        shutil.rmtree(doc_dir, ignore_errors=True)
        raise


def list_documents() -> list[dict]:
    """
    Return all uploaded documents.
    Also includes any documents present in ChromaDB that were indexed outside
    the API (e.g. via local test scripts) so they can be viewed and deleted.
    """
    records = _load_registry()
    known_ids = {record["id"] for record in records}

    chroma_docs = get_documents_summary_from_chroma()
    for doc_id, summary in chroma_docs.items():
        if doc_id not in known_ids:
            records.append(
                {
                    "id": summary["id"],
                    "filename": summary["filename"],
                    "status": summary["status"],
                    "page_count": summary["page_count"],
                    "chunk_count": summary["chunk_count"],
                    "uploaded_at": None,
                }
            )

    return records


def delete_document(document_id: str) -> dict:
    """
    Delete a document from ChromaDB, local upload storage, and the registry.
    Raises KeyError if the document does not exist.
    """
    records = _load_registry()
    in_registry = any(record["id"] == document_id for record in records)

    # Delete associated vectors from ChromaDB
    deleted_chunks = delete_document_chunks(document_id)

    # Delete stored PDF directory if it exists
    doc_dir = UPLOADS_DIR / document_id
    had_files = doc_dir.exists()
    if had_files:
        shutil.rmtree(doc_dir, ignore_errors=True)

    if not in_registry and deleted_chunks == 0 and not had_files:
        raise KeyError(f"Document '{document_id}' not found.")

    if in_registry:
        updated_records = [r for r in records if r["id"] != document_id]
        _save_registry(updated_records)

    return {
        "id": document_id,
        "deleted_chunks": deleted_chunks,
        "message": "Document deleted successfully.",
    }
