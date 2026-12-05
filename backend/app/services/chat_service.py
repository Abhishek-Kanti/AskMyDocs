"""
Chat service combining ChromaDB retrieval and Cohere answer generation.
"""

from app.services.generator import generate_answer
from app.services.retriever import retrieve_relevant_chunks
from app.services.vector_store import collection


def ask_question(question: str, top_k: int = 3) -> dict:
    """
    Retrieve relevant document chunks for the user's question, generate an
    answer with Cohere, and return the answer with deduplicated source pages.
    """
    cleaned_question = question.strip()
    if not cleaned_question:
        raise ValueError("Question cannot be empty.")

    total_chunks = collection.count()
    if total_chunks == 0:
        return {
            "answer": "No documents have been uploaded yet. Please upload a PDF document first.",
            "sources": [],
        }

    effective_top_k = min(max(top_k, 1), total_chunks)

    # Step 1: Retrieve relevant chunks from ChromaDB
    retrieved_chunks = retrieve_relevant_chunks(
        question=cleaned_question,
        top_k=effective_top_k,
    )

    if not retrieved_chunks:
        return {
            "answer": "I could not find any relevant information in the uploaded documents.",
            "sources": [],
        }

    # Step 2: Generate answer using the existing Cohere generator
    answer = generate_answer(
        question=cleaned_question,
        retrieved_chunks=retrieved_chunks,
    )

    # Step 3: Collect unique source citations (document name + page number)
    sources = []
    seen = set()

    for chunk in retrieved_chunks:
        metadata = chunk.get("metadata") or {}
        document_name = metadata.get("source", "Unknown document")
        page_number = metadata.get("page")
        document_id = metadata.get("document_id")

        source_key = (document_name, page_number)
        if source_key in seen:
            continue
        seen.add(source_key)

        sources.append(
            {
                "document_name": document_name,
                "page_number": page_number,
                "document_id": document_id,
            }
        )

    return {
        "answer": answer,
        "sources": sources,
    }
