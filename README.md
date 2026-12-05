# AskMyDocs

A simple RAG-based PDF document question-answering application built with a **FastAPI + ChromaDB + Cohere** backend and a **Vanilla HTML/CSS/JavaScript** frontend.

## Project Structure

```text
AskMyDocs/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── chat.py           # POST /chat
│   │   │   └── documents.py      # POST /documents/upload, GET /documents, DELETE /documents/{id}
│   │   ├── schemas/
│   │   │   ├── chat.py           # Chat request/response models
│   │   │   └── documents.py      # Document upload/list/delete models
│   │   ├── services/
│   │   │   ├── document_parser.py
│   │   │   ├── chunker.py
│   │   │   ├── embeddings.py
│   │   │   ├── vector_store.py
│   │   │   ├── retriever.py
│   │   │   ├── generator.py
│   │   │   ├── ingestion_service.py
│   │   │   └── chat_service.py
│   │   └── main.py               # FastAPI app + CORS + routers
│   ├── storage/                  # Local uploaded PDFs, documents.json, and ChromaDB data
│   ├── requirements.txt
│   └── .env                      # COHERE_API_KEY=...
└── frontend/
    ├── index.html
    ├── css/
    │   └── styles.css
    └── js/
        ├── api.js                # FastAPI client (http://localhost:8000)
        └── app.js                # UI state, document management, and chat logic
```

## Running Locally

### 1. Start the FastAPI Backend (`http://localhost:8000`)

From the project root:

```powershell
.\venv\Scripts\uvicorn.exe app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

Interactive API docs are available at **http://localhost:8000/docs**.

### 2. Start the Frontend (`http://localhost:3000`)

In a second terminal:

```powershell
python -m http.server 3000 --directory frontend
```

Then open **http://localhost:3000** in your browser.

## API Endpoints

- `GET /health` — Health check
- `POST /documents/upload` — Upload a PDF (`multipart/form-data`, field `file`), parse, chunk, embed, and store in ChromaDB
- `GET /documents` — List uploaded/indexed documents and their status
- `DELETE /documents/{id}` — Delete a document, its saved file, and its ChromaDB records
- `POST /chat` — Ask a question (`{ "question": "...", "top_k": 3 }`) and receive an AI answer with document name and page number sources
