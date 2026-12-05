
import os
from pathlib import Path

import cohere
from dotenv import load_dotenv


# Load environment variables from backend/.env
env_path = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(env_path)


def generate_answer(
    question: str,
    retrieved_chunks: list[dict]
) -> str:
    """
    Generate an answer using the user's question
    and the chunks retrieved from ChromaDB.
    """

    # Get the Cohere API key
    api_key = os.getenv("COHERE_API_KEY")

    if not api_key:
        raise ValueError("COHERE_API_KEY is missing from backend/.env")

    # Initialize the Cohere client
    client = cohere.ClientV2(api_key=api_key)

    # Combine retrieved chunks into a single context
    context = ""

    for index, chunk in enumerate(retrieved_chunks, start=1):
        metadata = chunk["metadata"]

        context += f"""
Source {index}:
Document: {metadata.get('source', 'Unknown')}
Page: {metadata.get('page', 'Unknown')}

Content:
{chunk['content']}

"""

    # Instructions for the LLM
    system_prompt = """
    You are a helpful document question-answering assistant.

    Answer the user's question using only the provided context.

    If the context does not contain enough information to answer,
    clearly say that you could not find the answer in the documents.

    Do not make up information or use outside knowledge.
    Keep your answers clear and concise.
    """

    # Construct the user's prompt
    user_prompt = f"""
    Context:
    {context}

    Question:
    {question}

    Answer:
    """

    # Send the prompt to Cohere.
    # command-a-plus-05-2026 requires thinking to be enabled. Keep a bounded
    # thinking token_budget and sufficient max_tokens so thinking does not
    # exhaust the output limit before the final text block is generated.
    response = client.chat(
        model="command-a-plus-05-2026",
        messages=[
            {
                "role": "system",
                "content": system_prompt
            },
            {
                "role": "user",
                "content": user_prompt
            }
        ],
        temperature=0.2,
        max_tokens=1500,
        thinking={
            "type": "enabled",
            "token_budget": 512
        }
    )

    # Extract final text blocks from response.message.content (ignoring thinking blocks).
    content_items = response.message.content or []
    text_parts = []
    thinking_parts = []
    block_types = []

    for item in content_items:
        item_type = getattr(item, "type", type(item).__name__)
        block_types.append(item_type)

        if item_type == "text" and getattr(item, "text", None):
            text_parts.append(item.text)
        elif item_type == "thinking" and getattr(item, "thinking", None):
            thinking_parts.append(item.thinking)

    answer = "\n".join(text_parts).strip()

    if not answer:
        finish_reason = getattr(response, "finish_reason", None)
        usage = getattr(response, "usage", None)
        thinking_len = sum(len(part) for part in thinking_parts)
        hint = (
            " The response hit MAX_TOKENS while thinking; increase max_tokens or lower thinking.token_budget."
            if finish_reason == "MAX_TOKENS"
            else ""
        )
        raise RuntimeError(
            "Cohere returned no text content block. "
            f"finish_reason={finish_reason!r}, "
            f"content_block_types={block_types}, "
            f"thinking_chars={thinking_len}, "
            f"usage={usage!r}.{hint}"
        )

    return answer
