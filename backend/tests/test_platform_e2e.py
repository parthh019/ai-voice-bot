from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

# Use an isolated temporary SQLite database for testing
tmp_db = Path(tempfile.gettempdir()) / "voicebot_e2e_test.db"
if tmp_db.exists():
    tmp_db.unlink()
os.environ["VOICEBOT_DB_PATH"] = str(tmp_db)

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from app.main import app


def run_tests() -> None:
    with TestClient(app) as client:
        # 1. System status & seeded bots
        r = client.get("/api/system/status")
        assert r.status_code == 200, r.text
        status = r.json()
        assert status["status"] == "ok"
        assert status["stats"]["bots"] == 2

        bots = client.get("/api/bots").json()
        assert len(bots) == 2
        aria = next(b for b in bots if b["id"] == "bot-aria-default")
        nova = next(b for b in bots if b["id"] == "bot-nova-booking")

        # 2. Override rule test on Aria
        turn1 = client.post(
            "/api/chat/turn",
            json={"bot_id": aria["id"], "message": "What is your cost?"},
        ).json()
        assert turn1["override_hit"] is not None
        assert "100% locally" in turn1["reply"]
        assert "A P I" in turn1["spoken_text"]  # Pronunciation rule applied!

        # 3. Knowledge Base RAG + Workflow Routing on Aria
        turn2 = client.post(
            "/api/chat/turn",
            json={
                "bot_id": aria["id"],
                "conversation_id": turn1["conversation_id"],
                "message": "Tell me about the platform guide and voice engines",
            },
        ).json()
        assert len(turn2["rag_chunks"]) >= 1
        assert any(step["node_type"] == "rag" for step in turn2["workflow_trace"])

        # 4. Long-Term Memory extraction
        turn3 = client.post(
            "/api/chat/turn",
            json={
                "bot_id": aria["id"],
                "conversation_id": turn1["conversation_id"],
                "message": "My name is Parth and I prefer short voice answers.",
            },
        ).json()
        assert len(turn3["new_memories"]) >= 1
        mems = client.get(f"/api/bots/{aria['id']}/memories").json()
        assert any("Parth" in m["fact"] for m in mems)

        # 5. Visual Workflow Slot Extraction + Static Speak Confirmation on Nova
        booking = client.post(
            "/api/chat/turn",
            json={
                "bot_id": nova["id"],
                "message": "Please book an appointment for tomorrow, parth@example.com",
            },
        ).json()
        assert booking["variables"].get("email") == "parth@example.com"
        assert booking["variables"].get("date") == "tomorrow"
        assert "parth@example.com" in booking["reply"]
        assert booking["latency"]["engine"] == "workflow:static_speak"

        # 6. Knowledge text ingestion + search
        doc = client.post(
            f"/api/bots/{aria['id']}/knowledge/text",
            json={"title": "Custom_Policy", "content": "Our refund window is 30 days for all local kits."},
        ).json()
        assert doc["chunk_count"] >= 1
        search = client.post(
            f"/api/bots/{aria['id']}/knowledge/search",
            json={"query": "refund window"},
        ).json()
        assert len(search["results"]) >= 1
        assert "30 days" in search["results"][0]["content"]

        # 7. Bot creation & prompt versioning
        new_bot = client.post("/api/bots", json={"name": "Test Tutor Bot"}).json()
        client.patch(
            f"/api/bots/{new_bot['id']}",
            json={"system_prompt": "You are a Socratic math tutor.", "prompt_note": "v2 test"},
        )
        versions = client.get(f"/api/bots/{new_bot['id']}/prompt-versions").json()
        assert len(versions) == 2

    if tmp_db.exists():
        tmp_db.unlink()
    print("ALL 7 END-TO-END PLATFORM TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
