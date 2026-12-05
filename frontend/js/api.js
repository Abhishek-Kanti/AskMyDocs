/**
 * AskMyDocs API Module
 * --------------------
 * All communication with the FastAPI backend is isolated in this file.
 *
 * Connected endpoints:
 * - POST   /documents/upload
 * - GET    /documents
 * - DELETE /documents/{id}
 * - POST   /chat
 */

// Configurable backend base URL.
// You can change this value directly or define `window.ASKMYDOCS_API_URL` before loading the app.
export const API_BASE_URL = window.ASKMYDOCS_API_URL || "http://localhost:8000";

/**
 * Shared fetch wrapper with consistent network and HTTP error handling.
 *
 * @param {string} endpoint - Path relative to API_BASE_URL (e.g. "/documents")
 * @param {RequestInit} [options] - Standard fetch options
 * @returns {Promise<any>} Parsed JSON body, or null for empty responses
 */
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  let response;

  try {
    response = await fetch(url, options);
  } catch (networkError) {
    const error = new Error(
      `Unable to reach the backend at ${API_BASE_URL}. Make sure the FastAPI server is running.`
    );
    error.isNetworkError = true;
    error.cause = networkError;
    throw error;
  }

  // Handle non-2xx HTTP error responses gracefully
  if (!response.ok) {
    let message = `Request failed (${response.status} ${response.statusText})`;

    try {
      const errorData = await response.json();
      if (typeof errorData?.detail === "string") {
        message = errorData.detail;
      } else if (Array.isArray(errorData?.detail) && errorData.detail[0]?.msg) {
        message = errorData.detail[0].msg;
      } else if (typeof errorData?.message === "string") {
        message = errorData.message;
      }
    } catch {
      // Response body was not JSON; keep the HTTP status message
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }

  return null;
}

/**
 * Map a DocumentResponse object from FastAPI to the UI document shape.
 *
 * @param {{ id: string, filename: string, status: string, page_count?: number, chunk_count?: number, uploaded_at?: string|null }} doc
 */
function mapDocument(doc) {
  return {
    id: doc.id,
    name: doc.filename,
    status: doc.status,
    pageCount: doc.page_count ?? null,
    chunkCount: doc.chunk_count ?? null,
    uploadedAt: doc.uploaded_at ?? null,
  };
}

/**
 * Upload a PDF document to the backend for parsing, chunking, embedding, and indexing.
 * Endpoint: POST /documents/upload
 *
 * @param {File} file - PDF file selected by the user
 * @returns {Promise<{ id: string, name: string, status: string, pageCount: number|null, chunkCount: number|null, uploadedAt: string|null }>}
 */
export async function uploadDocument(file) {
  const formData = new FormData();
  formData.append("file", file);

  const data = await apiRequest("/documents/upload", {
    method: "POST",
    body: formData,
  });

  return mapDocument(data);
}

/**
 * Fetch the list of uploaded documents and their ingestion statuses.
 * Endpoint: GET /documents
 *
 * @returns {Promise<Array<{ id: string, name: string, status: string, pageCount: number|null, chunkCount: number|null, uploadedAt: string|null }>>}
 */
export async function getDocuments() {
  const data = await apiRequest("/documents", {
    method: "GET",
  });

  const list = Array.isArray(data?.documents) ? data.documents : [];
  return list.map(mapDocument);
}

/**
 * Send a user question to the RAG chat endpoint.
 * Endpoint: POST /chat
 *
 * @param {string} question - The user's question text
 * @param {number} [topK=3] - Number of relevant chunks to retrieve
 * @returns {Promise<{ answer: string, sources: Array<{ documentName: string, pageNumber: number|null, documentId: string|null }> }>}
 */
export async function sendChatQuestion(question, topK = 3) {
  const data = await apiRequest("/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      question,
      top_k: topK,
    }),
  });

  const rawSources = Array.isArray(data?.sources) ? data.sources : [];

  return {
    answer: data?.answer ?? "",
    sources: rawSources.map((source) => ({
      documentName: source.document_name || "Unknown document",
      pageNumber: source.page_number ?? null,
      documentId: source.document_id ?? null,
    })),
  };
}

/**
 * Delete an uploaded document and its ChromaDB vectors by ID.
 * Endpoint: DELETE /documents/{id}
 *
 * @param {string} documentId
 * @returns {Promise<{ id: string, deleted_chunks: number, message: string }>}
 */
export async function deleteDocument(documentId) {
  return apiRequest(`/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
}
