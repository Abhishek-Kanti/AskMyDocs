
# from app.services.retriever import retrieve_relevant_chunks


# # Ask a question about the indexed document.
# question = "What is the notice period?"

# # Retrieve the three most relevant chunks.
# results = retrieve_relevant_chunks(
#     question=question,
#     top_k=3
# )

# print("Question:", question)
# print("\nRetrieved chunks:", len(results))

# for index, result in enumerate(results, start=1):
#     print(f"\n--- Result {index} ---")
#     print("Source:", result["metadata"]["source"])
#     print("Page:", result["metadata"]["page"])
#     print("Distance:", result["distance"])
#     print("Content:", result["content"][:500])


from app.services.retriever import retrieve_relevant_chunks
from app.services.generator import generate_answer


# Ask a question about the indexed document
question = "What is the notice period?"

# Retrieve relevant chunks
retrieved_chunks = retrieve_relevant_chunks(
    question=question,
    top_k=3
)

# Generate an answer using the retrieved context
answer = generate_answer(
    question=question,
    retrieved_chunks=retrieved_chunks
)

print("\nQuestion:", question)
print("\nGenerated Answer:")
print(answer)
