from __future__ import annotations

import json
import math
import re
import uuid
from collections import Counter
from io import BytesIO
from typing import Any

from app.database import db_session, parse_json_field, utc_now
from app.services.llm_service import get_ollama_embedding

STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "of",
    "with", "by", "is", "are", "was", "were", "be", "been", "this", "that",
    "it", "as", "from", "about", "what", "how", "when", "where", "who", "can",
    "you", "i", "we", "they", "my", "your", "our", "me", "do", "does",
}


def tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def chunk_text(text: str, chunk_size: int = 450, chunk_overlap: int = 60) -> list[str]:
    cleaned = re.sub(r"\r\n?", "\n", text).strip()
    if not cleaned:
        return []
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if len(current) + len(para) + 2 <= chunk_size:
            current = f"{current}\n\n{para}".strip() if current else para
        else:
            if current:
                chunks.append(current)
            if len(para) <= chunk_size:
                current = para
            else:
                start = 0
                step = max(chunk_size - chunk_overlap, 100)
                while start < len(para):
                    chunks.append(para[start : start + chunk_size].strip())
                    start += step
                current = ""
    if current:
        chunks.append(current)
    return chunks


def extract_text_from_file(filename: str, raw_bytes: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        try:
            from pypdf import PdfReader

            reader = PdfReader(BytesIO(raw_bytes))
            return "\n\n".join((page.extract_text() or "") for page in reader.pages)
        except Exception as exc:
            raise ValueError(f"Failed to parse PDF: {exc}") from exc
    if lower.endswith(".docx"):
        try:
            from docx import Document

            doc = Document(BytesIO(raw_bytes))
            return "\n\n".join(p.text for p in doc.paragraphs if p.text.strip())
        except Exception as exc:
            raise ValueError(f"Failed to parse DOCX: {exc}") from exc
    return raw_bytes.decode("utf-8", errors="ignore")


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def lexical_score(query_tokens: list[str], chunk_content: str) -> float:
    if not query_tokens:
        return 0.0
    doc_tokens = tokenize(chunk_content)
    if not doc_tokens:
        return 0.0
    counts = Counter(doc_tokens)
    q_counts = Counter(query_tokens)
    overlap = sum(min(counts[t], q_counts[t]) for t in q_counts if t in counts)
    unique_hits = sum(1 for t in set(query_tokens) if t in counts)
    coverage = unique_hits / max(len(set(query_tokens)), 1)
    density = overlap / max(math.sqrt(len(doc_tokens)), 1.0)
    return 0.65 * coverage + 0.35 * min(density, 1.0)


async def ingest_document(
    *,
    bot_id: str,
    filename: str,
    file_type: str,
    content: str,
    chunk_size: int = 450,
    chunk_overlap: int = 60,
) -> dict[str, Any]:
    chunks = chunk_text(content, chunk_size=chunk_size, chunk_overlap=chunk_overlap)
    doc_id = str(uuid.uuid4())
    now = utc_now()

    embeddings: list[list[float] | None] = []
    for ch in chunks:
        emb = await get_ollama_embedding(ch)
        embeddings.append(emb)

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO knowledge_docs (id, bot_id, filename, file_type, chunk_count, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (doc_id, bot_id, filename, file_type, len(chunks), "ready", now),
        )
        for idx, (ch, emb) in enumerate(zip(chunks, embeddings)):
            conn.execute(
                """
                INSERT INTO knowledge_chunks (id, doc_id, bot_id, chunk_index, content, embedding_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (str(uuid.uuid4()), doc_id, bot_id, idx, ch, json.dumps(emb) if emb else None),
            )

    return {
        "id": doc_id,
        "bot_id": bot_id,
        "filename": filename,
        "file_type": file_type,
        "chunk_count": len(chunks),
        "status": "ready",
        "created_at": now,
    }


async def search_knowledge(bot_id: str, query: str, top_k: int = 4) -> list[dict[str, Any]]:
    query_tokens = tokenize(query)
    query_emb = await get_ollama_embedding(query)

    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT c.id, c.doc_id, c.chunk_index, c.content, c.embedding_json, d.filename
            FROM knowledge_chunks c
            JOIN knowledge_docs d ON d.id = c.doc_id
            WHERE c.bot_id = ?
            """,
            (bot_id,),
        ).fetchall()

    scored: list[dict[str, Any]] = []
    for row in rows:
        lex = lexical_score(query_tokens, row["content"])
        emb = parse_json_field(row["embedding_json"], None)
        vec = cosine_similarity(query_emb, emb) if (query_emb and emb) else 0.0
        score = (0.55 * vec + 0.45 * lex) if (query_emb and emb) else lex
        if score > 0.08:
            scored.append(
                {
                    "chunk_id": row["id"],
                    "doc_id": row["doc_id"],
                    "filename": row["filename"],
                    "chunk_index": row["chunk_index"],
                    "content": row["content"],
                    "score": round(score, 4),
                }
            )

    scored.sort(key=lambda item: item["score"], reverse=True)
    return scored[:top_k]
