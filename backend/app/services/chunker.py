
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document


def split_documents(documents: list[Document]) -> list[Document]:
    """
    Split page-level documents into smaller chunks.
    Original metadata is preserved in every chunk.
    """

    # Configure how documents should be split
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=50
    )

    # Split the documents while preserving their metadata
    chunks = text_splitter.split_documents(documents)

    return chunks
