import os, shutil
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

from app.rag_pipeline import add_pdf, remove_pdf, get_files, answer, UPLOAD_FOLDER
app = FastAPI(title="Document Q&A RAG")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AskRequest(BaseModel):
    question: str


@app.get("/")
def root():
    return {"status": "running"}


@app.get("/files")
def list_files():
    return {"files": get_files()}


@app.post("/upload")
async def upload(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are supported.")

    os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    dest = os.path.join(UPLOAD_FOLDER, file.filename)

    with open(dest, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        result = add_pdf(dest)
    except Exception as e:
        os.remove(dest)
        raise HTTPException(500, f"Failed to process PDF: {str(e)}")

    return {
        "message": f"'{file.filename}' uploaded and indexed ✅",
        "active_files": result["files"],
        "total_chunks": result["chunks"],
    }


@app.delete("/files/{filename}")
async def delete_file(filename: str):
    if filename not in get_files():
        raise HTTPException(404, f"'{filename}' not found.")
    result = remove_pdf(filename)
    return {
        "message": f"'{filename}' deleted 🗑️",
        "active_files": result["files"],
        "total_chunks": result["chunks"],
    }


@app.post("/ask")
async def ask(req: AskRequest):
    q = req.question.strip()
    if not q:
        raise HTTPException(400, "Question cannot be empty.")
    result = answer(q)
    return {"question": q, "answer": result["answer"], "sources": result["sources"]}