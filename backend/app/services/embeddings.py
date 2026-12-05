
from sentence_transformers import SentenceTransformer


# Load the embedding model
# The model converts text into 384-dimensional vectors.
model = SentenceTransformer("all-MiniLM-L6-v2")


def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Convert a list of text chunks into embedding vectors.
    """

    embeddings = model.encode(
        texts,
        convert_to_numpy=True
    )

    return embeddings.tolist()
