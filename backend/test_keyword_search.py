
from app.services.document_parser import parse_pdf

documents = parse_pdf("backend/storage/NDA_Abhishek.pdf")

keywords = ["notice period", "termination", "resignation"]

for document in documents:
    text = document.page_content.lower()

    for keyword in keywords:
        if keyword in text:
            print(f"\nFound '{keyword}' on page {document.metadata['page']}")

            position = text.find(keyword)

            print(
                document.page_content[
                    max(0, position - 200):
                    position + 500
                ]
            )
