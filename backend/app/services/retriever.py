
from app.services.embeddings import generate_embeddings
from app.services.vector_store import collection


def retrieve_relevant_chunks(
    question: str,
    top_k: int = 3
) -> list[dict]:
    """
    Find the most relevant document chunks for a user's question.
    """

    # Convert the user's question into an embedding.
    # We use the same model that generated our document embeddings.
    query_embedding = generate_embeddings([question])[0]

    # Search ChromaDB for the nearest vectors.
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        include=["documents", "metadatas", "distances"]
    )

    retrieved_chunks = []

    # Extract the results returned by ChromaDB.
    for index in range(len(results["documents"][0])):
        retrieved_chunks.append({
            "content": results["documents"][0][index],
            "metadata": results["metadatas"][0][index],
            "distance": results["distances"][0][index]
        })

    return retrieved_chunks
