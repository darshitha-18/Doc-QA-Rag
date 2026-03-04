# DocMind — Document Q&A System

A local RAG (Retrieval-Augmented Generation) application that lets you upload PDF documents and have a conversation with them. Built from scratch using FastAPI, LangChain, ChromaDB, and LLaMA 3.

![Python](https://img.shields.io/badge/Python-3.11-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-green)
![LangChain](https://img.shields.io/badge/LangChain-latest-orange)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## What it does

Upload one or more PDF files and ask questions about their content. The system finds the most relevant sections from your documents and generates a grounded answer — with source references showing exactly which file and page the answer came from.

No hallucinations. No outside knowledge. Just your documents.

---

## How it works
```
PDF Upload → Text Extraction → Chunking → Embedding → ChromaDB
                                                            ↓
          Answer ← LLaMA 3 (Groq) ← Relevant Chunks ← User Query
```

1. PDFs are parsed and split into overlapping text chunks
2. Each chunk is converted into a vector using a local embedding model
3. When you ask a question, the most semantically similar chunks are retrieved
4. LLaMA 3 generates an answer using only the retrieved context

---

## Tech Stack

| Layer | Tool |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | FastAPI (Python) |
| RAG Framework | LangChain |
| Embeddings | `all-MiniLM-L6-v2` — runs locally |
| Vector Database | ChromaDB — runs locally |
| LLM | LLaMA 3.1 8B via Groq API |

---

## Features

- Upload multiple PDFs and query across all of them
- Delete individual documents — knowledge base updates instantly
- Answers are strictly grounded in uploaded content
- Source references show which file and page each answer came from
- Clean, minimal chat interface
- Fully local embeddings — no data sent to external services except the LLM query

---

## Getting Started

### Prerequisites

- Python 3.11
- A free Groq API key — [console.groq.com](https://console.groq.com)

### Setup
```bash
# 1. Clone the repo
git clone https://github.com/your-username/doc-qa-rag.git
cd doc-qa-rag

# 2. Create and activate virtual environment
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# Mac/Linux
source venv/bin/activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Add your Groq API key
# Create a file: backend/.env
# Add this line:
GROQ_API_KEY=your_key_here

# 5. Start the backend
uvicorn app.main:app --reload
```

Then open `frontend/index.html` in your browser.

---

## Project Structure
```
doc-qa-rag/
├── backend/
│   ├── app/
│   │   ├── main.py           # FastAPI routes
│   │   ├── rag_pipeline.py   # Core RAG logic
│   │   └── config.py         # Settings
│   ├── uploads/              # Uploaded PDFs (git ignored)
│   ├── vectorstore/          # ChromaDB data (git ignored)
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js
└── README.md
```

---

## Environment Variables

| Variable | Description |
|---|---|
| `GROQ_API_KEY` | Your Groq API key |

---

## License

MIT