from __future__ import annotations

import re
import uuid
from typing import Any

from app.database import db_session, utc_now

FACT_PATTERNS = [
    ("identity", re.compile(r"\b(?:my name is|i am|i'm|call me)\s+([A-Z][a-zA-Z]{1,25}(?:\s+[A-Z][a-zA-Z]{1,25})?)", re.I)),
    ("contact", re.compile(r"\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b")),
    ("preference", re.compile(r"\b(?:i prefer|i like|i love|my favorite is)\s+([^.!?\n]{3,80})", re.I)),
    ("location", re.compile(r"\b(?:i live in|i am from|i'm from|based in)\s+([^.!?\n]{2,50})", re.I)),
]


def get_memories(bot_id: str, user_key: str = "default-user", limit: int = 12) -> list[dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, bot_id, user_key, category, fact, confidence, created_at
            FROM user_memories
            WHERE bot_id = ? AND user_key = ?
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (bot_id, user_key, limit),
        ).fetchall()
    return [dict(r) for r in rows]


def add_memory(
    *,
    bot_id: str,
    user_key: str,
    category: str,
    fact: str,
    confidence: float = 0.9,
) -> dict[str, Any]:
    fact_clean = fact.strip()
    now = utc_now()
    with db_session() as conn:
        existing = conn.execute(
            """
            SELECT id, bot_id, user_key, category, fact, confidence, created_at
            FROM user_memories
            WHERE bot_id = ? AND user_key = ? AND lower(fact) = lower(?)
            """,
            (bot_id, user_key, fact_clean),
        ).fetchone()
        if existing:
            return dict(existing)
        mem_id = str(uuid.uuid4())
        conn.execute(
            """
            INSERT INTO user_memories (id, bot_id, user_key, category, fact, confidence, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (mem_id, bot_id, user_key, category, fact_clean, confidence, now),
        )
    return {
        "id": mem_id,
        "bot_id": bot_id,
        "user_key": user_key,
        "category": category,
        "fact": fact_clean,
        "confidence": confidence,
        "created_at": now,
    }


def extract_and_save_memories(bot_id: str, user_key: str, user_message: str) -> list[dict[str, Any]]:
    saved: list[dict[str, Any]] = []
    for category, pattern in FACT_PATTERNS:
        match = pattern.search(user_message)
        if not match:
            continue
        value = match.group(1).strip(" .,!?")
        if category == "identity":
            # Avoid false positives like "I am fine" or "I am looking"
            if value.lower() in {"fine", "good", "okay", "ok", "great", "here", "ready", "looking", "trying", "asking"}:
                continue
            fact = f"User's name is {value}"
        elif category == "contact":
            fact = f"User's email is {value}"
        elif category == "preference":
            fact = f"User prefers {value}"
        else:
            fact = f"User is located in {value}"
        saved.append(add_memory(bot_id=bot_id, user_key=user_key, category=category, fact=fact, confidence=0.88))
    return saved
