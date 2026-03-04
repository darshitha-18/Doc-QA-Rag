import os
import shutil
from langchain_community.document_loaders import PyMuPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_groq import ChatGroq
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

# ── Config ────────────────────────────────────────────────────────────────────
GROQ_API_KEY      = os.getenv("GROQ_API_KEY")
UPLOAD_FOLDER     = "uploads"
VECTORSTORE_FOLDER = "vectorstore"
CHUNK_SIZE        = 500
CHUNK_OVERLAP     = 50
TOP_K_RESULTS     = 4
MODEL_NAME        = "llama-3.1-8b-instant"
EMBEDDING_MODEL   = "all-MiniLM-L6-v2"

# ── Singletons ────────────────────────────────────────────────────────────────
embeddings = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)
llm        = ChatGroq(api_key=GROQ_API_KEY, model_name=MODEL_NAME)

prompt = PromptTemplate(
    input_variables=["context", "question"],
    template="""You are a helpful assistant. Answer the question using ONLY the context below.
If the answer is not found in the context, say exactly: "I could not find an answer in the uploaded documents."
Do NOT use any outside knowledge. Do NOT make up information.

Context:
{context}

Question: {question}

Answer:"""
)

# ── In-memory file registry ───────────────────────────────────────────────────
# { filename: absolute_path }
_file_registry: dict[str, str] = {}


def _rebuild_vectorstore():
    """Wipe and rebuild vectorstore from current _file_registry."""
    if os.path.exists(VECTORSTORE_FOLDER):
        shutil.rmtree(VECTORSTORE_FOLDER)

    active = [p for p in _file_registry.values() if os.path.exists(p)]
    if not active:
        return 0

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP
    )
    all_chunks = []
    for path in active:
        docs   = PyMuPDFLoader(path).load()
        chunks = splitter.split_documents(docs)
        chunks = [c for c in chunks if c.page_content.strip()]
        for c in chunks:
            c.metadata["source_file"] = os.path.basename(path)
        all_chunks.extend(chunks)

    if not all_chunks:
        return 0

    Chroma.from_documents(
        documents=all_chunks,
        embedding=embeddings,
        persist_directory=VECTORSTORE_FOLDER
    )
    return len(all_chunks)


# ── Public API ────────────────────────────────────────────────────────────────

def add_pdf(pdf_path: str) -> dict:
    filename = os.path.basename(pdf_path)
    _file_registry[filename] = pdf_path
    chunks = _rebuild_vectorstore()
    return {"files": list(_file_registry.keys()), "chunks": chunks}


def remove_pdf(filename: str) -> dict:
    path = _file_registry.pop(filename, None)
    if path and os.path.exists(path):
        os.remove(path)
    chunks = _rebuild_vectorstore()
    return {"files": list(_file_registry.keys()), "chunks": chunks}


def get_files() -> list[str]:
    return list(_file_registry.keys())


def answer(question: str) -> dict:
    if not _file_registry:
        return {"answer": "No documents uploaded. Please upload a PDF first.", "sources": []}

    if not os.path.exists(VECTORSTORE_FOLDER):
        return {"answer": "Knowledge base is empty. Please re-upload your PDFs.", "sources": []}

    vectorstore = Chroma(
        persist_directory=VECTORSTORE_FOLDER,
        embedding_function=embeddings
    )
    retriever = vectorstore.as_retriever(search_kwargs={"k": TOP_K_RESULTS})

    chain = (
        {"context": retriever | (lambda docs: "\n\n".join(d.page_content for d in docs)),
         "question": RunnablePassthrough()}
        | prompt
        | llm
        | StrOutputParser()
    )

    source_docs = retriever.invoke(question)
    sources = []
    for d in source_docs:
        label = f"{d.metadata.get('source_file','?')} — p.{d.metadata.get('page', 0) + 1}"
        if label not in sources:
            sources.append(label)

    return {"answer": chain.invoke(question), "sources": sources}