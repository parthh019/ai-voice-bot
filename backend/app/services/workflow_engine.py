from __future__ import annotations

import re
from typing import Any
import httpx
from jinja2 import Template

from app.services.rag_service import search_knowledge


def render_template_text(template_str: str, context: dict[str, Any]) -> str:
    try:
        return Template(template_str).render(**context)
    except Exception:
        return template_str


def _extract_variable(user_message: str, var_name: str, pattern: str = "") -> str | None:
    if pattern:
        try:
            m = re.search(pattern, user_message, flags=re.IGNORECASE)
            if m:
                return (m.group(1) if m.groups() else m.group(0)).strip()
        except re.error:
            pass

    lower_var = var_name.lower()
    if "email" in lower_var:
        m = re.search(r"\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b", user_message)
        return m.group(1) if m else None
    if "phone" in lower_var:
        m = re.search(r"(\+?\d[\d\s\-()]{7,16}\d)", user_message)
        return m.group(1).strip() if m else None
    if "date" in lower_var or "day" in lower_var:
        m = re.search(
            r"\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}(?:/\d{2,4})?)\b",
            user_message,
            flags=re.IGNORECASE,
        )
        return m.group(1) if m else None
    if "name" in lower_var:
        m = re.search(r"\b(?:my name is|i am|i'm|name:?)\s+([A-Z][a-zA-Z]{1,25}(?:\s+[A-Z][a-zA-Z]{1,25})?)", user_message, flags=re.IGNORECASE)
        return m.group(1).strip() if m else None
    return None


def _edge_matches(edge: dict[str, Any], user_message: str, variables: dict[str, Any]) -> bool:
    data = edge.get("data") or {}
    label = (edge.get("label") or data.get("label") or "").strip()
    cond_type = data.get("conditionType") or "always"
    cond_val = str(data.get("conditionValue") or "").strip()

    msg_lower = user_message.lower()

    if cond_type == "always" or (not cond_val and not label):
        return True
    if cond_type == "default":
        return False
    if cond_type == "contains":
        keywords = [k.strip().lower() for k in cond_val.split(",") if k.strip()]
        return any(k in msg_lower for k in keywords)
    if cond_type == "regex":
        try:
            return re.search(cond_val, user_message, flags=re.IGNORECASE) is not None
        except re.error:
            return False
    if cond_type == "var_exists":
        return bool(variables.get(cond_val))
    if cond_type == "var_missing":
        return not bool(variables.get(cond_val))
    return False


async def execute_workflow(
    *,
    bot_id: str,
    graph: dict[str, Any],
    user_message: str,
    state: dict[str, Any],
    use_rag: bool = True,
) -> dict[str, Any]:
    """Traverses the visual React Flow JSON graph for one conversational turn."""
    nodes = graph.get("nodes") or []
    edges = graph.get("edges") or []

    if not nodes:
        return {
            "trace": [],
            "active_node_id": None,
            "node_prompt": "",
            "static_response": None,
            "rag_chunks": [],
            "state": state,
        }

    node_map = {n["id"]: n for n in nodes}
    outgoing: dict[str, list[dict[str, Any]]] = {}
    for edge in edges:
        outgoing.setdefault(edge["source"], []).append(edge)

    variables = dict(state.get("variables") or {})
    start_node = next((n for n in nodes if (n.get("data") or {}).get("nodeType") == "start"), nodes[0])
    current_id = start_node["id"]

    trace: list[dict[str, Any]] = []
    rag_chunks: list[dict[str, Any]] = []
    node_prompt_parts: list[str] = []
    static_response: str | None = None
    last_node_id = current_id

    max_hops = 12
    visited_in_turn: set[str] = set()

    for _ in range(max_hops):
        node = node_map.get(current_id)
        if not node or current_id in visited_in_turn:
            break
        visited_in_turn.add(current_id)
        last_node_id = current_id

        data = node.get("data") or {}
        ntype = data.get("nodeType") or "conversation"
        label = data.get("label") or ntype
        trace.append({"node_id": current_id, "node_type": ntype, "label": label})

        if ntype == "extract":
            var_name = str(data.get("variableName") or "extracted_value")
            pattern = str(data.get("regexPattern") or "")
            val = _extract_variable(user_message, var_name, pattern)
            if val:
                variables[var_name] = val

        elif ntype == "rag":
            if use_rag:
                top_k = int(data.get("topK") or 4)
                rag_chunks = await search_knowledge(bot_id, user_message, top_k=top_k)
                variables["rag_hits"] = len(rag_chunks)

        elif ntype == "action":
            set_key = str(data.get("setVariableKey") or "").strip()
            set_val = str(data.get("setVariableValue") or "").strip()
            if set_key:
                variables[set_key] = render_template_text(set_val, variables)
            webhook_url = str(data.get("webhookUrl") or "").strip()
            if webhook_url.startswith(("http://127.0.0.1", "http://localhost")):
                try:
                    async with httpx.AsyncClient(timeout=3.0) as client:
                        resp = await client.post(
                            webhook_url,
                            json={"bot_id": bot_id, "message": user_message, "variables": variables},
                        )
                        variables["last_action_status"] = resp.status_code
                except Exception:
                    variables["last_action_status"] = "unreachable"

        elif ntype == "static_speak":
            tmpl = str(data.get("template") or data.get("prompt") or "")
            if tmpl:
                static_response = render_template_text(tmpl, {**variables, "user_message": user_message})
            break

        elif ntype == "conversation":
            prompt_text = str(data.get("prompt") or "").strip()
            if prompt_text:
                node_prompt_parts.append(prompt_text)
            break

        elif ntype == "end":
            tmpl = str(data.get("template") or data.get("prompt") or "Thank you for chatting. Goodbye!")
            static_response = render_template_text(tmpl, variables)
            break

        # Choose next edge
        candidates = outgoing.get(current_id, [])
        if not candidates:
            break

        next_edge = None
        default_edge = None
        for edge in candidates:
            edata = edge.get("data") or {}
            if edata.get("conditionType") == "default":
                default_edge = edge
                continue
            if _edge_matches(edge, user_message, variables):
                next_edge = edge
                break

        chosen = next_edge or default_edge
        if not chosen:
            break
        current_id = chosen["target"]

    new_state = {
        **state,
        "last_node_id": last_node_id,
        "variables": variables,
    }

    return {
        "trace": trace,
        "active_node_id": last_node_id,
        "node_prompt": "\n".join(node_prompt_parts),
        "static_response": static_response,
        "rag_chunks": rag_chunks,
        "state": new_state,
    }
