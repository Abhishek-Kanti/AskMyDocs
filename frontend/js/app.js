/**
 * AskMyDocs Frontend Application
 * ------------------------------
 * Handles UI interactions, document list rendering, PDF upload validation,
 * chat messages, source citations, loading indicators, and error states.
 */

import {
  API_BASE_URL,
  uploadDocument,
  getDocuments,
  sendChatQuestion,
  deleteDocument,
} from "./api.js";

// ============================================================================
// DOM Element References
// ============================================================================

const elements = {
  // Sidebar & responsive drawer controls
  sidebar: document.getElementById("sidebar"),
  sidebarBackdrop: document.getElementById("sidebar-backdrop"),
  openSidebarBtn: document.getElementById("open-sidebar-btn"),
  closeSidebarBtn: document.getElementById("close-sidebar-btn"),

  // Upload controls
  pdfFileInput: document.getElementById("pdf-file-input"),
  uploadBtn: document.getElementById("upload-btn"),
  dropzone: document.getElementById("dropzone"),
  uploadLoading: document.getElementById("upload-loading"),
  uploadLoadingText: document.getElementById("upload-loading-text"),

  // Document list
  documentCount: document.getElementById("document-count"),
  refreshDocsBtn: document.getElementById("refresh-docs-btn"),
  documentsLoading: document.getElementById("documents-loading"),
  documentsEmpty: document.getElementById("documents-empty"),
  documentList: document.getElementById("document-list"),

  // Backend status indicator
  apiStatusDot: document.getElementById("api-status-dot"),
  apiStatusText: document.getElementById("api-status-text"),

  // Error banner
  errorBanner: document.getElementById("error-banner"),
  errorBannerText: document.getElementById("error-banner-text"),
  dismissErrorBtn: document.getElementById("dismiss-error-btn"),

  // Chat area
  clearChatBtn: document.getElementById("clear-chat-btn"),
  chatMessages: document.getElementById("chat-messages"),
  welcomeState: document.getElementById("welcome-state"),
  messageList: document.getElementById("message-list"),
  chatForm: document.getElementById("chat-form"),
  chatInput: document.getElementById("chat-input"),
  sendBtn: document.getElementById("send-btn"),
  suggestionChips: document.querySelectorAll(".suggestion-chip"),
};

// ============================================================================
// Application State
// ============================================================================

const state = {
  documents: [],
  isUploading: false,
  isGeneratingAnswer: false,
  isLoadingDocuments: false,
};

// ============================================================================
// Status & Error UI Helpers
// ============================================================================

/**
 * Show a dismissible error banner at the top of the chat panel.
 * @param {string} message
 */
function showError(message) {
  elements.errorBannerText.textContent = message;
  elements.errorBanner.hidden = false;
}

/**
 * Hide the error banner.
 */
function clearError() {
  elements.errorBanner.hidden = true;
  elements.errorBannerText.textContent = "";
}

/**
 * Update the backend connection status indicator in the sidebar footer.
 * @param {"idle"|"online"|"offline"} status
 */
function setBackendStatus(status) {
  const hostLabel = API_BASE_URL.replace(/^https?:\/\//, "");
  elements.apiStatusDot.className = `status-dot status-dot--${status}`;

  if (status === "online") {
    elements.apiStatusText.textContent = `Connected: ${hostLabel}`;
  } else if (status === "offline") {
    elements.apiStatusText.textContent = `Backend offline (${hostLabel})`;
  } else {
    elements.apiStatusText.textContent = `Backend: ${hostLabel}`;
  }
}

// ============================================================================
// Sidebar Drawer (Mobile / Small Screens)
// ============================================================================

function openSidebar() {
  elements.sidebar.classList.add("is-open");
  elements.sidebarBackdrop.hidden = false;
}

function closeSidebar() {
  elements.sidebar.classList.remove("is-open");
  elements.sidebarBackdrop.hidden = true;
}

// ============================================================================
// Documents: Loading, Uploading, Deleting, Rendering
// ============================================================================

/**
 * Classify a status string into one of the styled badge variants.
 * @param {string} status
 * @returns {"ready"|"processing"|"error"|"unknown"}
 */
function getStatusCategory(status) {
  const normalized = String(status || "").toLowerCase();

  if (["ready", "completed", "indexed", "processed", "done"].includes(normalized)) {
    return "ready";
  }
  if (["processing", "uploading", "pending", "queued", "indexing"].includes(normalized)) {
    return "processing";
  }
  if (["error", "failed"].includes(normalized)) {
    return "error";
  }
  return "unknown";
}

/**
 * Render the list of uploaded documents in the sidebar.
 */
function renderDocuments() {
  elements.documentCount.textContent = String(state.documents.length);
  elements.documentList.innerHTML = "";

  const hasDocuments = state.documents.length > 0;
  elements.documentsEmpty.hidden = hasDocuments || state.isLoadingDocuments;

  if (!hasDocuments) {
    return;
  }

  for (const doc of state.documents) {
    const li = document.createElement("li");
    li.className = "document-item";

    // Document info container (icon + name + status badge)
    const infoDiv = document.createElement("div");
    infoDiv.className = "document-info";

    const nameRow = document.createElement("div");
    nameRow.className = "document-name-row";

    // Inline PDF file icon
    const iconSpan = document.createElement("span");
    iconSpan.className = "document-icon";
    iconSpan.setAttribute("aria-hidden", "true");
    iconSpan.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
      </svg>
    `;

    const nameSpan = document.createElement("span");
    nameSpan.className = "document-name";
    nameSpan.textContent = doc.name || "Untitled PDF";
    nameSpan.title = doc.name || "Untitled PDF";

    nameRow.append(iconSpan, nameSpan);

    // Ingestion status badge
    const metaDiv = document.createElement("div");
    metaDiv.className = "document-meta";

    const category = getStatusCategory(doc.status);
    const statusBadge = document.createElement("span");
    statusBadge.className = `status-badge status-badge--${category}`;

    if (category === "processing") {
      const miniSpinner = document.createElement("span");
      miniSpinner.className = "spinner";
      miniSpinner.style.width = "10px";
      miniSpinner.style.height = "10px";
      miniSpinner.setAttribute("aria-hidden", "true");
      statusBadge.appendChild(miniSpinner);
    }

    const statusText = document.createElement("span");
    statusText.textContent = doc.status || "unknown";
    statusBadge.appendChild(statusText);

    metaDiv.appendChild(statusBadge);

    if (doc.pageCount !== null && doc.pageCount !== undefined) {
      const pageMeta = document.createElement("span");
      pageMeta.className = "document-pages";
      pageMeta.textContent = `${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}`;
      metaDiv.appendChild(pageMeta);
    }

    infoDiv.append(nameRow, metaDiv);

    // Delete button (only active if backend provided a document ID)
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "icon-btn delete-doc-btn";
    deleteBtn.title = "Delete document";
    deleteBtn.setAttribute("aria-label", `Delete ${doc.name || "document"}`);
    deleteBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
        <path d="M10 11v6"></path>
        <path d="M14 11v6"></path>
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
      </svg>
    `;

    if (doc.id === undefined || doc.id === null) {
      deleteBtn.disabled = true;
      deleteBtn.title = "Document ID unavailable";
    } else {
      deleteBtn.addEventListener("click", () => handleDeleteDocument(doc.id, deleteBtn));
    }

    li.append(infoDiv, deleteBtn);
    elements.documentList.appendChild(li);
  }
}

/**
 * Fetch uploaded documents from GET /documents.
 * @param {boolean} [showErrorsToUser=true]
 */
async function loadDocuments(showErrorsToUser = true) {
  state.isLoadingDocuments = true;
  elements.documentsLoading.hidden = false;
  elements.documentsEmpty.hidden = true;
  elements.refreshDocsBtn.disabled = true;

  try {
    const documents = await getDocuments();
    state.documents = documents;
    setBackendStatus("online");
    clearError();
  } catch (error) {
    if (error.isNetworkError) {
      setBackendStatus("offline");
    }
    if (showErrorsToUser) {
      showError(error.message);
    }
  } finally {
    state.isLoadingDocuments = false;
    elements.documentsLoading.hidden = true;
    elements.refreshDocsBtn.disabled = false;
    renderDocuments();
  }
}

/**
 * Validate that the selected file is a PDF before uploading.
 * @param {File} file
 * @returns {boolean}
 */
function isPdfFile(file) {
  const hasPdfMime = file.type === "application/pdf";
  const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
  return hasPdfMime || hasPdfExtension;
}

/**
 * Upload a PDF document via POST /documents/upload.
 * @param {File} file
 */
async function handleFileUpload(file) {
  if (!file || state.isUploading) {
    return;
  }

  clearError();

  if (!isPdfFile(file)) {
    showError("Please select a valid PDF (.pdf) file.");
    return;
  }

  state.isUploading = true;
  elements.uploadBtn.disabled = true;
  elements.uploadLoadingText.textContent = `Uploading "${file.name}"...`;
  elements.uploadLoading.hidden = false;

  try {
    const uploadedDoc = await uploadDocument(file);
    setBackendStatus("online");

    // Add the newly uploaded document to the top of the list (or update if same ID exists)
    const existingIndex =
      uploadedDoc.id !== undefined && uploadedDoc.id !== null
        ? state.documents.findIndex((item) => item.id === uploadedDoc.id)
        : -1;

    if (existingIndex >= 0) {
      state.documents[existingIndex] = uploadedDoc;
    } else {
      state.documents.unshift(uploadedDoc);
    }

    renderDocuments();
  } catch (error) {
    if (error.isNetworkError) {
      setBackendStatus("offline");
    }
    showError(`Upload failed: ${error.message}`);
  } finally {
    state.isUploading = false;
    elements.uploadBtn.disabled = false;
    elements.uploadLoading.hidden = true;
    // Reset file input so selecting the same file again still triggers "change"
    elements.pdfFileInput.value = "";
  }
}

/**
 * Delete a document via DELETE /documents/{id}.
 * @param {string|number} documentId
 * @param {HTMLButtonElement} buttonEl
 */
async function handleDeleteDocument(documentId, buttonEl) {
  clearError();
  buttonEl.disabled = true;

  try {
    await deleteDocument(documentId);
    setBackendStatus("online");
    state.documents = state.documents.filter((doc) => doc.id !== documentId);
    renderDocuments();
  } catch (error) {
    if (error.isNetworkError) {
      setBackendStatus("offline");
    }
    buttonEl.disabled = false;
    showError(`Could not delete document: ${error.message}`);
  }
}

// ============================================================================
// Chat: Rendering Messages, Citations, Loading State, Submitting Questions
// ============================================================================

/**
 * Scroll the chat viewport to the latest message.
 */
function scrollChatToBottom() {
  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

/**
 * Hide the welcome screen once the conversation begins.
 */
function hideWelcomeState() {
  elements.welcomeState.hidden = true;
}

/**
 * Append a user question message bubble to the chat list.
 * @param {string} text
 */
function appendUserMessage(text) {
  hideWelcomeState();

  const wrapper = document.createElement("article");
  wrapper.className = "message message--user";

  const roleLabel = document.createElement("span");
  roleLabel.className = "message-role";
  roleLabel.textContent = "You";

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = text;

  wrapper.append(roleLabel, bubble);
  elements.messageList.appendChild(wrapper);
  scrollChatToBottom();
}

/**
 * Create the source references section shown below an AI answer.
 * @param {Array<{ documentName: string, pageNumber: number|string|null }>} sources
 * @returns {HTMLElement}
 */
function createSourcesElement(sources) {
  const block = document.createElement("div");
  block.className = "sources-block";

  const heading = document.createElement("h4");
  heading.className = "sources-heading";
  heading.textContent = "Sources";

  const list = document.createElement("div");
  list.className = "sources-list";

  for (const source of sources) {
    const pill = document.createElement("span");
    pill.className = "source-pill";

    const docSpan = document.createElement("span");
    docSpan.className = "source-doc-name";
    docSpan.textContent = source.documentName || "Unknown document";
    pill.appendChild(docSpan);

    if (source.pageNumber !== null && source.pageNumber !== undefined && source.pageNumber !== "") {
      const separator = document.createElement("span");
      separator.textContent = "·";
      separator.setAttribute("aria-hidden", "true");

      const pageSpan = document.createElement("span");
      pageSpan.className = "source-page";
      pageSpan.textContent = `Page ${source.pageNumber}`;

      pill.append(separator, pageSpan);
    }

    list.appendChild(pill);
  }

  block.append(heading, list);
  return block;
}

/**
 * Safely parse inline Markdown (`**bold**`, `*italic*`, `` `code` ``) into DOM nodes.
 * Uses text nodes rather than raw HTML so API text can never inject scripts.
 *
 * @param {string} text
 * @returns {DocumentFragment}
 */
function renderInlineMarkdown(text) {
  const fragment = document.createDocumentFragment();
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*)/g;

  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const token = match[0];

    if (token.startsWith("`") && token.endsWith("`")) {
      const codeEl = document.createElement("code");
      codeEl.textContent = token.slice(1, -1);
      fragment.appendChild(codeEl);
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      const strongEl = document.createElement("strong");
      strongEl.textContent = token.slice(2, -2);
      fragment.appendChild(strongEl);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      const emEl = document.createElement("em");
      emEl.textContent = token.slice(1, -1);
      fragment.appendChild(emEl);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
  }

  return fragment;
}

/**
 * Safely render basic Markdown (paragraphs, headings, bullet/numbered lists,
 * fenced code blocks, and inline bold/italic/code) into clean DOM nodes.
 *
 * @param {string} markdown
 * @returns {DocumentFragment}
 */
function renderMarkdown(markdown) {
  const fragment = document.createDocumentFragment();
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");

  let paragraphLines = [];
  let listEl = null;
  let listType = null; // "ul" or "ol"
  let inCodeBlock = false;
  let codeLines = [];

  function flushParagraph() {
    if (paragraphLines.length === 0) return;

    const p = document.createElement("p");
    paragraphLines.forEach((line, idx) => {
      if (idx > 0) p.appendChild(document.createElement("br"));
      p.appendChild(renderInlineMarkdown(line));
    });
    fragment.appendChild(p);
    paragraphLines = [];
  }

  function flushList() {
    if (!listEl) return;
    fragment.appendChild(listEl);
    listEl = null;
    listType = null;
  }

  function flushCodeBlock() {
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.textContent = codeLines.join("\n");
    pre.appendChild(code);
    fragment.appendChild(pre);
    codeLines = [];
  }

  for (const line of lines) {
    const trimmed = line.trim();

    // Fenced code blocks (```)
    if (trimmed.startsWith("```")) {
      if (inCodeBlock) {
        flushCodeBlock();
        inCodeBlock = false;
      } else {
        flushParagraph();
        flushList();
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // Blank line ends current paragraph or list
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      const headingEl = document.createElement(level === 1 ? "h3" : "h4");
      headingEl.appendChild(renderInlineMarkdown(headingMatch[2]));
      fragment.appendChild(headingEl);
      continue;
    }

    // Unordered list item (- item or * item)
    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (listType !== "ul") {
        flushList();
        listEl = document.createElement("ul");
        listType = "ul";
      }
      const li = document.createElement("li");
      li.appendChild(renderInlineMarkdown(ulMatch[1]));
      listEl.appendChild(li);
      continue;
    }

    // Ordered list item (1. item)
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (listType !== "ol") {
        flushList();
        listEl = document.createElement("ol");
        listType = "ol";
      }
      const li = document.createElement("li");
      li.appendChild(renderInlineMarkdown(olMatch[1]));
      listEl.appendChild(li);
      continue;
    }

    // Regular paragraph line
    flushList();
    paragraphLines.push(trimmed);
  }

  if (inCodeBlock) {
    flushCodeBlock();
  }
  flushParagraph();
  flushList();

  return fragment;
}

/**
 * Append an AI-generated answer and its source references below it.
 * @param {string} answer
 * @param {Array<{ documentName: string, pageNumber: number|string|null }>} sources
 */
function appendAssistantMessage(answer, sources = []) {
  hideWelcomeState();

  const wrapper = document.createElement("article");
  wrapper.className = "message message--assistant";

  const roleLabel = document.createElement("span");
  roleLabel.className = "message-role";
  roleLabel.textContent = "AskMyDocs";

  const bubble = document.createElement("div");
  bubble.className = "message-bubble message-bubble--formatted";
  const content = answer || "No answer text was returned by the server.";
  bubble.appendChild(renderMarkdown(content));

  wrapper.append(roleLabel, bubble);

  if (Array.isArray(sources) && sources.length > 0) {
    wrapper.appendChild(createSourcesElement(sources));
  }

  elements.messageList.appendChild(wrapper);
  scrollChatToBottom();
}

/**
 * Append a graceful inline error message inside the chat stream.
 * @param {string} errorMessage
 */
function appendErrorMessage(errorMessage) {
  hideWelcomeState();

  const wrapper = document.createElement("article");
  wrapper.className = "message message--assistant message--error";

  const roleLabel = document.createElement("span");
  roleLabel.className = "message-role";
  roleLabel.textContent = "AskMyDocs";

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = `Sorry, I couldn't generate an answer. ${errorMessage}`;

  wrapper.append(roleLabel, bubble);
  elements.messageList.appendChild(wrapper);
  scrollChatToBottom();
}

/**
 * Insert a loading indicator bubble while waiting for POST /chat.
 * @returns {HTMLElement} Reference to the loading node so it can be removed later
 */
function showThinkingIndicator() {
  const wrapper = document.createElement("article");
  wrapper.className = "message message--assistant";
  wrapper.setAttribute("aria-label", "Generating answer");

  const roleLabel = document.createElement("span");
  roleLabel.className = "message-role";
  roleLabel.textContent = "AskMyDocs";

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = `
    <div class="typing-indicator">
      <span class="typing-dots" aria-hidden="true">
        <span></span><span></span><span></span>
      </span>
      <span>Searching documents and generating answer...</span>
    </div>
  `;

  wrapper.append(roleLabel, bubble);
  elements.messageList.appendChild(wrapper);
  scrollChatToBottom();

  return wrapper;
}

/**
 * Adjust textarea height automatically up to CSS max-height and update send button state.
 */
function updateChatInputState() {
  elements.chatInput.style.height = "auto";
  elements.chatInput.style.height = `${elements.chatInput.scrollHeight}px`;

  const hasText = elements.chatInput.value.trim().length > 0;
  elements.sendBtn.disabled = !hasText || state.isGeneratingAnswer;
}

/**
 * Handle submitting a chat question to POST /chat.
 * @param {Event} event
 */
async function handleChatSubmit(event) {
  event.preventDefault();

  const question = elements.chatInput.value.trim();
  if (!question || state.isGeneratingAnswer) {
    return;
  }

  clearError();
  appendUserMessage(question);

  // Clear and reset the input box immediately
  elements.chatInput.value = "";
  state.isGeneratingAnswer = true;
  updateChatInputState();

  const thinkingNode = showThinkingIndicator();

  try {
    const result = await sendChatQuestion(question);
    setBackendStatus("online");
    thinkingNode.remove();
    appendAssistantMessage(result.answer, result.sources);
  } catch (error) {
    if (error.isNetworkError) {
      setBackendStatus("offline");
    }
    thinkingNode.remove();
    showError(error.message);
    appendErrorMessage(error.message);
  } finally {
    state.isGeneratingAnswer = false;
    updateChatInputState();
    elements.chatInput.focus();
  }
}

/**
 * Clear the visible chat conversation and restore the welcome screen.
 */
function clearChat() {
  elements.messageList.innerHTML = "";
  elements.welcomeState.hidden = false;
  clearError();
  elements.chatInput.focus();
}

// ============================================================================
// Event Listeners & Initialization
// ============================================================================

function bindEventListeners() {
  // Mobile sidebar drawer controls
  elements.openSidebarBtn.addEventListener("click", openSidebar);
  elements.closeSidebarBtn.addEventListener("click", closeSidebar);
  elements.sidebarBackdrop.addEventListener("click", closeSidebar);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSidebar();
    }
  });

  // Upload button opens hidden PDF file picker
  elements.uploadBtn.addEventListener("click", () => {
    elements.pdfFileInput.click();
  });

  elements.pdfFileInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  });

  // Drag-and-drop support on the upload dropzone
  elements.dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.dropzone.classList.add("is-dragover");
  });

  elements.dropzone.addEventListener("dragleave", () => {
    elements.dropzone.classList.remove("is-dragover");
  });

  elements.dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.dropzone.classList.remove("is-dragover");

    const file = event.dataTransfer?.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  });

  // Document list refresh
  elements.refreshDocsBtn.addEventListener("click", () => loadDocuments(true));

  // Error banner dismiss
  elements.dismissErrorBtn.addEventListener("click", clearError);

  // Chat form & keyboard behavior (Enter sends, Shift+Enter adds a newline)
  elements.chatForm.addEventListener("submit", handleChatSubmit);
  elements.chatInput.addEventListener("input", updateChatInputState);
  elements.chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!elements.sendBtn.disabled) {
        elements.chatForm.requestSubmit();
      }
    }
  });

  elements.clearChatBtn.addEventListener("click", clearChat);

  // Clicking a starter suggestion chip populates the input box
  elements.suggestionChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const prompt = chip.getAttribute("data-prompt") || "";
      elements.chatInput.value = prompt;
      updateChatInputState();
      elements.chatInput.focus();
    });
  });
}

function init() {
  setBackendStatus("idle");
  bindEventListeners();
  updateChatInputState();

  // Attempt to load existing documents on startup.
  // Pass `false` so the page starts cleanly if the backend isn't running yet,
  // while still updating the sidebar's backend status indicator.
  loadDocuments(false);
}

init();
