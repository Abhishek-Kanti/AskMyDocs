
import pymupdf

from pathlib import Path
from langchain_core.documents import Document


def parse_pdf(file_path: str) -> list[Document]:
    """
    Extract text from a PDF and convert each page
    into a LangChain Document object.
    """

    documents = []

    # Get the original filename for metadata
    file_name = Path(file_path).name

    # Open the PDF
    pdf = pymupdf.open(file_path)

    # Extract text from each page
    for page_number, page in enumerate(pdf, start=1):

        # Extract text from the current page
        page_text = page.get_text("text").strip()

        # Skip pages that contain no extractable text
        if not page_text:
            continue

        # Convert the extracted text into a Document
        document = Document(
            page_content=page_text,
            metadata={
                "source": file_name,
                "page": page_number,
                "file_type": "pdf"
            }
        )

        documents.append(document)

    pdf.close()

    return documents
