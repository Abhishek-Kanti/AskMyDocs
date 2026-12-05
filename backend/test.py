"""
AskMyDocs — Complete End-to-End RAG Flow Walkthrough
----------------------------------------------------
Run this script to see every stage of the RAG pipeline in order:
  1. Parse PDF into page-level documents
  2. Split pages into overlapping text chunks
  3. Generate vector embeddings for each chunk
  4. Store chunks and embeddings in ChromaDB
  5. Retrieve the most relevant chunks for a question
  6. Generate a grounded answer with Cohere + display source pages
  7. Clean up the demo document's vectors from ChromaDB

Usage (from project root or inside backend/):
  .\venv\Scripts\python.exe backend\test.py
"""

from pathlib import Path
import sys

# Make `from app.services...` work whether run from project root or `backend/`
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.chunker import split_documents
from app.services.document_parser import parse_pdf
from app.services.embeddings import generate_embeddings
from app.services.generator import generate_answer
from app.services.retriever import retrieve_relevant_chunks
from app.services.vector_store import (
    collection,
    delete_document_chunks,
    store_chunks,
)

# Sample PDF and question used for the walkthrough
PDF_PATH = BACKEND_DIR / "storage" / "NDA_Abhishek.pdf"
DOCUMENT_ID = "tutorial_demo_doc"
QUESTION = "What is the notice period?"
TOP_K = 3


def print_header(step_number: int, title: str) -> None:
    print(f"\n{'=' * 70}")
    print(f"STEP {step_number}: {title}")
    print("=" * 70)


def main() -> None:
    # Remove any leftover chunks from a previous run of this tutorial script
    delete_document_chunks(DOCUMENT_ID)

    # ------------------------------------------------------------------
    # Step 1: Parse the PDF into page-level Documents
    # ------------------------------------------------------------------
    print_header(1, "Parse PDF Document")
    documents = parse_pdf(str(PDF_PATH))
    print(f"PDF file      : {PDF_PATH.name}")
    print(f"Pages parsed  : {len(documents)}")
    print(f"Page 1 meta   : {documents[0].metadata}")
    print(f"Page 1 preview: {documents[0].page_content[:200]!r}...")

    # ------------------------------------------------------------------
    # Step 2: Split page documents into smaller overlapping chunks
    # ------------------------------------------------------------------
    print_header(2, "Split Pages into Text Chunks")
    chunks = split_documents(documents)
    print(f"Total chunks  : {len(chunks)}")
    print(f"Chunk 1 length: {len(chunks[0].page_content)} characters")
    print(f"Chunk 1 meta  : {chunks[0].metadata}")
    print(f"Chunk 1 text  :\n{chunks[0].page_content[:250]}...")

    # ------------------------------------------------------------------
    # Step 3: Generate embeddings for every chunk
    # ------------------------------------------------------------------
    print_header(3, "Generate Vector Embeddings")
    texts = [chunk.page_content for chunk in chunks]
    embeddings = generate_embeddings(texts)
    print(f"Embeddings generated : {len(embeddings)}")
    print(f"Vector dimensions    : {len(embeddings[0])}")
    print(f"First 5 vector values: {[round(v, 4) for v in embeddings[0][:5]]}")

    # ------------------------------------------------------------------
    # Step 4: Store chunks, embeddings, and metadata in ChromaDB
    # ------------------------------------------------------------------
    print_header(4, "Store Chunks in ChromaDB")
    total_stored = store_chunks(
        chunks=chunks,
        embeddings=embeddings,
        document_id=DOCUMENT_ID,
    )
    print(f"Document ID          : {DOCUMENT_ID}")
    print(f"Chunks stored        : {total_stored}")
    print(f"Total DB records     : {collection.count()}")

    try:
        # ------------------------------------------------------------------
        # Step 5: Retrieve the most relevant chunks for the user's question
        # ------------------------------------------------------------------
        print_header(5, "Retrieve Relevant Chunks")
        print(f"Question: {QUESTION}")
        retrieved_chunks = retrieve_relevant_chunks(
            question=QUESTION,
            top_k=TOP_K,
        )
        print(f"Top {len(retrieved_chunks)} chunks retrieved:")

        for index, chunk in enumerate(retrieved_chunks, start=1):
            meta = chunk["metadata"]
            snippet = chunk["content"].replace("\n", " ")[:180]
            print(
                f"\n  [{index}] Source: {meta.get('source')} | "
                f"Page: {meta.get('page')} | Distance: {chunk['distance']:.4f}"
            )
            print(f"      Preview: {snippet}...")

        # ------------------------------------------------------------------
        # Step 6: Generate the final answer using Cohere
        # ------------------------------------------------------------------
        print_header(6, "Generate Answer with Cohere")
        answer = generate_answer(
            question=QUESTION,
            retrieved_chunks=retrieved_chunks,
        )
        print(f"Question:\n  {QUESTION}\n")
        print(f"Answer:\n{answer}\n")

        # Display unique source document + page references
        seen_sources = []
        for chunk in retrieved_chunks:
            meta = chunk["metadata"]
            ref = (meta.get("source", "Unknown"), meta.get("page", "Unknown"))
            if ref not in seen_sources:
                seen_sources.append(ref)

        print("Source References:")
        for doc_name, page_num in seen_sources:
            print(f"  - {doc_name} (Page {page_num})")
    finally:
        # ------------------------------------------------------------------
        # Step 7: Clean up demo chunks so this script is safe to re-run
        # ------------------------------------------------------------------
        print_header(7, "Cleanup Demo Records from ChromaDB")
        deleted = delete_document_chunks(DOCUMENT_ID)
        print(f"Deleted {deleted} chunks for '{DOCUMENT_ID}'.")
        print(f"Remaining DB records : {collection.count()}")


if __name__ == "__main__":
    main()
