from __future__ import annotations

import re
from typing import Any

from app.database import db_session


def check_response_overrides(bot_id: str, user_message: str) -> dict[str, Any] | None:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, rule_type, pattern, response_text, priority
            FROM response_overrides
            WHERE bot_id = ? AND enabled = 1
            ORDER BY priority ASC, created_at ASC
            """,
            (bot_id,),
        ).fetchall()

    msg_clean = user_message.strip()
    msg_lower = msg_clean.lower()

    for row in rows:
        rtype = row["rule_type"]
        pattern = row["pattern"]
        matched = False
        if rtype == "exact":
            matched = msg_lower == pattern.strip().lower()
        elif rtype in ("contains", "blocked_topic"):
            matched = pattern.strip().lower() in msg_lower
        elif rtype == "regex":
            try:
                matched = re.search(pattern, msg_clean, flags=re.IGNORECASE) is not None
            except re.error:
                matched = False

        if matched:
            return {
                "override_id": row["id"],
                "rule_type": rtype,
                "pattern": pattern,
                "response_text": row["response_text"],
            }
    return None


def apply_pronunciation_rules(bot_id: str, text: str) -> str:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT term, phonetic
            FROM pronunciation_rules
            WHERE bot_id = ? AND enabled = 1
            """,
            (bot_id,),
        ).fetchall()

    spoken = text
    for row in rows:
        term = row["term"]
        phonetic = row["phonetic"]
        if not term:
            continue
        try:
            spoken = re.sub(rf"\b{re.escape(term)}\b", phonetic, spoken, flags=re.IGNORECASE)
        except re.error:
            spoken = spoken.replace(term, phonetic)
    return spoken
