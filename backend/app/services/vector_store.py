
from pathlib import Path
import chromadb


# Resolve backend/storage/chroma_db relative to this file so it works
# regardless of the working directory used to launch FastAPI or scripts.
CHROMA_DB_PATH = Path(__file__).resolve().parents[2] / "storage" / "chroma_db"
CHROMA_DB_PATH.parent.mkdir(parents=True, exist_ok=True)

# Create a persistent ChromaDB client.
# Data will be saved locally and available after restarting the app.
client = chromadb.PersistentClient(
    path=str(CHROMA_DB_PATH)
)


# Create or retrieve our collection.
# A collection is similar to a table in a relational database.
collection = client.get_or_create_collection(
    name="askmydocs"
)


def store_chunks(chunks, embeddings, document_id: str):
    """
    Store text chunks, their embeddings and metadata in ChromaDB.
    """

    ids = []

    # Generate a unique ID for every chunk.
    for index in range(len(chunks)):
        ids.append(f"{document_id}_chunk_{index}")

    # Store the chunks and their associated data.
    collection.add(
        ids=ids,
        documents=[chunk.page_content for chunk in chunks],
        embeddings=embeddings,
        metadatas=[
            {
                **chunk.metadata,
                "document_id": document_id
            }
            for chunk in chunks
        ]
    )

    return len(chunks)


def delete_document_chunks(document_id: str) -> int:
    """
    Delete all ChromaDB chunks belonging to a given document_id.
    Returns the number of deleted chunks.
    """
    existing = collection.get(
        where={"document_id": document_id},
        include=[]
    )
    chunk_ids = existing.get("ids") or []

    if not chunk_ids:
        return 0

    collection.delete(where={"document_id": document_id})
    return len(chunk_ids)


def get_documents_summary_from_chroma() -> dict[str, dict]:
    """
    Summarize documents currently stored in ChromaDB, keyed by document_id.
    Useful for keeping document listing in sync with any pre-indexed vectors.
    """
    if collection.count() == 0:
        return {}

    records = collection.get(include=["metadatas"])
    metadatas = records.get("metadatas") or []

    summary: dict[str, dict] = {}
    for meta in metadatas:
        if not meta:
            continue
        doc_id = meta.get("document_id")
        if not doc_id:
            continue

        if doc_id not in summary:
            summary[doc_id] = {
                "id": doc_id,
                "filename": meta.get("source", "Unknown.pdf"),
                "status": "ready",
                "chunk_count": 0,
                "pages": set(),
            }

        summary[doc_id]["chunk_count"] += 1
        page = meta.get("page")
        if page is not None:
            summary[doc_id]["pages"].add(page)

    # Convert page sets to integer page counts
    for item in summary.values():
        item["page_count"] = len(item.pop("pages"))

    return summary

