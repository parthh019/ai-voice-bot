import React, { useCallback, useEffect, useState } from "react";
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { GitBranch, Plus, Save, Trash2 } from "lucide-react";
import { api } from "../api";
import type { Bot, WorkflowItem } from "../types";
import type { ThemeMode } from "../utils/theme";

const NODE_ACCENTS: Record<string, string> = {
  start: "var(--success)",
  condition: "var(--layer-voice)",
  rag: "var(--info)",
  extract: "var(--primary)",
  action: "var(--text-subtle)",
  conversation: "var(--primary)",
  static_speak: "var(--success)",
  end: "var(--danger)",
};

const StudioNode: React.FC<NodeProps> = ({ data, selected }) => {
  const ntype = String(data.nodeType || "conversation");
  const accent = NODE_ACCENTS[ntype] || "var(--primary)";
  return (
    <div
      className="px-3.5 py-2.5 min-w-44 transition"
      style={{
        backgroundColor: "var(--surface)",
        color: "var(--heading)",
        border: `1.5px solid ${selected ? "var(--primary)" : "var(--border-strong)"}`,
        borderLeft: `4px solid ${accent}`,
        borderRadius: "8px",
        boxShadow: selected ? "var(--input-focus-ring)" : "var(--shadow-sm)",
      }}
    >
      {ntype !== "start" && (
        <Handle
          type="target"
          position={Position.Left}
          style={{ background: "var(--primary)", width: 9, height: 9, border: "2px solid var(--surface)" }}
        />
      )}
      <div className="vitoz-mono text-[9.5px] uppercase tracking-wider font-semibold" style={{ color: accent }}>
        {ntype}
      </div>
      <div className="text-[12.5px] font-semibold mt-0.5" style={{ color: "var(--heading)" }}>
        {String(data.label || ntype)}
      </div>
      {ntype !== "end" && (
        <Handle
          type="source"
          position={Position.Right}
          style={{ background: "var(--primary)", width: 9, height: 9, border: "2px solid var(--surface)" }}
        />
      )}
    </div>
  );
};

const nodeTypes = { studioNode: StudioNode };

const PALETTE = [
  { type: "condition", label: "Condition Router", color: "var(--layer-voice)" },
  { type: "rag", label: "RAG Knowledge", color: "var(--info)" },
  { type: "extract", label: "Extract Variable", color: "var(--primary)" },
  { type: "action", label: "Action / Webhook", color: "var(--text-subtle)" },
  { type: "conversation", label: "AI Conversation", color: "var(--primary)" },
  { type: "static_speak", label: "Static Speak", color: "var(--success)" },
  { type: "end", label: "End Call", color: "var(--danger)" },
];

interface Props {
  bot: Bot;
  theme?: ThemeMode;
}

export const WorkflowBuilderPage: React.FC<Props> = ({ bot, theme = "light" }) => {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [activeWf, setActiveWf] = useState<WorkflowItem | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const loadWorkflows = async () => {
    const list = await api.listWorkflows(bot.id);
    setWorkflows(list);
    const chosen = list.find((w) => w.is_active) || list[0] || null;
    setActiveWf(chosen);
    if (chosen) {
      setNodes(chosen.graph?.nodes || []);
      setEdges(chosen.graph?.edges || []);
    } else {
      setNodes([]);
      setEdges([]);
    }
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  };

  useEffect(() => {
    loadWorkflows().catch(() => {});
  }, [bot.id]);

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            label: "Always",
            data: { conditionType: "always", conditionValue: "" },
          },
          eds
        )
      ),
    [setEdges]
  );

  const addNode = (nodeType: string, label: string) => {
    const id = `${nodeType}-${Date.now().toString().slice(-4)}`;
    const newNode: Node = {
      id,
      type: "studioNode",
      position: { x: 260 + Math.random() * 240, y: 120 + Math.random() * 180 },
      data: {
        nodeType,
        label,
        prompt: nodeType === "conversation" ? "Respond clearly based on the user's request." : "",
        template: nodeType === "static_speak" ? "Here is your confirmed answer." : "",
        variableName: nodeType === "extract" ? "email" : "",
        topK: 4,
      },
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const handleSave = async () => {
    if (!activeWf || saving) return;
    setSaving(true);
    try {
      const updated = await api.updateWorkflow(activeWf.id, {
        name: activeWf.name,
        description: activeWf.description,
        graph: { nodes, edges },
        is_active: true,
      });
      setActiveWf(updated);
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : { ...w, is_active: false })));
      setToast(`Saved "${updated.name}" (v${updated.version}) and set active.`);
      setTimeout(() => setToast(""), 2600);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = async () => {
    const created = await api.createWorkflow(bot.id, {
      name: `Custom Flow ${workflows.length + 1}`,
      description: "Visual control-flow pipeline",
      is_active: true,
      graph: {
        nodes: [
          { id: "start-1", type: "studioNode", position: { x: 80, y: 160 }, data: { nodeType: "start", label: "Start" } },
          { id: "conv-1", type: "studioNode", position: { x: 360, y: 160 }, data: { nodeType: "conversation", label: "AI Reply", prompt: "Answer concisely." } },
        ],
        edges: [{ id: "e1", source: "start-1", target: "conv-1", data: { conditionType: "always" } }],
      },
    });
    setWorkflows((prev) => [created, ...prev.map((w) => ({ ...w, is_active: false }))]);
    setActiveWf(created);
    setNodes(created.graph.nodes);
    setEdges(created.graph.edges);
    setToast(`Created and activated "${created.name}".`);
    setTimeout(() => setToast(""), 2600);
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) || null;

  const updateNodeData = (patch: Record<string, any>) => {
    if (!selectedNodeId) return;
    setNodes((prev) =>
      prev.map((n) => (n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n))
    );
  };

  const updateEdgeData = (patch: Record<string, any>, label?: string) => {
    if (!selectedEdgeId) return;
    setEdges((prev) =>
      prev.map((e) =>
        e.id === selectedEdgeId
          ? { ...e, label: label !== undefined ? label : e.label, data: { ...(e.data || {}), ...patch } }
          : e
      )
    );
  };

  return (
    <div className="flex flex-col gap-4" style={{ minHeight: "calc(100vh - 138px)" }}>
      {/* Orchestration Toolbar */}
      <div
        className="vitoz-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
        style={{ background: "var(--bg-hero)" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: "var(--primary-soft)", color: "var(--primary)", border: "1px solid var(--primary-border)" }}
          >
            <GitBranch className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[15px] font-semibold" style={{ color: "var(--heading)" }}>
              {activeWf ? activeWf.name : "Workflow Canvas"}
            </div>
            <div className="vitoz-helper">
              Connect nodes, define conditional branches, and activate live.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select workflow"
            value={activeWf?.id || ""}
            onChange={(e) => {
              const wf = workflows.find((w) => w.id === e.target.value) || null;
              setActiveWf(wf);
              setNodes(wf?.graph?.nodes || []);
              setEdges(wf?.graph?.edges || []);
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            className="vitoz-select"
            style={{ width: "auto", minWidth: 210, height: 32, fontSize: 12.5 }}
          >
            {workflows.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} {w.is_active ? "(Active)" : ""} · v{w.version}
              </option>
            ))}
          </select>
          <button type="button" onClick={handleCreateNew} className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm">
            <Plus className="w-3.5 h-3.5" /> New Flow
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!activeWf || saving}
            className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save & Activate"}
          </button>
        </div>
      </div>

      {toast && (
        <div className="vitoz-alert vitoz-alert-success text-[12.5px]" role="status">
          <span>{toast}</span>
        </div>
      )}

      {/* Node Palette */}
      <div className="vitoz-card px-4 py-2.5 flex flex-wrap items-center gap-2">
        <span
          className="vitoz-mono text-[10.5px] uppercase tracking-wider font-medium mr-1"
          style={{ color: "var(--text-subtle)" }}
        >
          Add Node:
        </span>
        {PALETTE.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => addNode(item.type, item.label)}
            className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
            style={{ height: 30, fontSize: 12 }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.label}
          </button>
        ))}
      </div>

      {/* Canvas + Inspector */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-4" style={{ minHeight: "480px" }}>
        <div
          className="lg:col-span-3 vitoz-card overflow-hidden"
          style={{ backgroundColor: "var(--surface-muted)", minHeight: 480 }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_e, node) => {
              setSelectedNodeId(node.id);
              setSelectedEdgeId(null);
            }}
            onEdgeClick={(_e, edge) => {
              setSelectedEdgeId(edge.id);
              setSelectedNodeId(null);
            }}
            onPaneClick={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            fitView
          >
            <Background color={theme === "dark" ? "rgba(223,232,255,0.14)" : "#d5d8e2"} gap={20} />
            <Controls />
            <MiniMap
              nodeColor={theme === "dark" ? "#a95ef8" : "#7c3aed"}
              maskColor={theme === "dark" ? "rgba(12, 15, 22, 0.72)" : "rgba(250, 249, 252, 0.72)"}
            />
          </ReactFlow>
        </div>

        {/* Property Inspector */}
        <aside className="vitoz-card flex flex-col overflow-hidden">
          <div className="vitoz-card-header">
            <h2 className="vitoz-card-title">
              {selectedNode ? "Node Properties" : selectedEdge ? "Branch Condition" : "Inspector"}
            </h2>
          </div>

          <div className="vitoz-card-body overflow-y-auto space-y-3.5">
            {selectedNode && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="wf-node-label" className="vitoz-label">
                    Label
                  </label>
                  <input
                    id="wf-node-label"
                    value={String(selectedNode.data.label || "")}
                    onChange={(e) => updateNodeData({ label: e.target.value })}
                    className="vitoz-input"
                  />
                </div>

                {selectedNode.data.nodeType === "conversation" && (
                  <div>
                    <label htmlFor="wf-node-prompt" className="vitoz-label">
                      Node Prompt Overlay
                    </label>
                    <textarea
                      id="wf-node-prompt"
                      rows={5}
                      value={String(selectedNode.data.prompt || "")}
                      onChange={(e) => updateNodeData({ prompt: e.target.value })}
                      className="vitoz-textarea"
                    />
                  </div>
                )}

                {(selectedNode.data.nodeType === "static_speak" || selectedNode.data.nodeType === "end") && (
                  <div>
                    <label htmlFor="wf-node-template" className="vitoz-label">
                      Spoken Template (supports {"{{var}}"})
                    </label>
                    <textarea
                      id="wf-node-template"
                      rows={4}
                      value={String(selectedNode.data.template || "")}
                      onChange={(e) => updateNodeData({ template: e.target.value })}
                      className="vitoz-textarea"
                    />
                  </div>
                )}

                {selectedNode.data.nodeType === "extract" && (
                  <>
                    <div>
                      <label htmlFor="wf-extract-var" className="vitoz-label">
                        Variable Name (e.g. email, date, name, phone)
                      </label>
                      <input
                        id="wf-extract-var"
                        value={String(selectedNode.data.variableName || "")}
                        onChange={(e) => updateNodeData({ variableName: e.target.value })}
                        className="vitoz-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="wf-extract-regex" className="vitoz-label">
                        Optional Custom Regex
                      </label>
                      <input
                        id="wf-extract-regex"
                        placeholder="Leave blank for built-in extractor"
                        value={String(selectedNode.data.regexPattern || "")}
                        onChange={(e) => updateNodeData({ regexPattern: e.target.value })}
                        className="vitoz-input vitoz-mono"
                      />
                    </div>
                  </>
                )}

                {selectedNode.data.nodeType === "rag" && (
                  <div>
                    <label htmlFor="wf-rag-topk" className="vitoz-label">
                      Top-K Chunks
                    </label>
                    <input
                      id="wf-rag-topk"
                      type="number"
                      min={1}
                      max={10}
                      value={Number(selectedNode.data.topK || 4)}
                      onChange={(e) => updateNodeData({ topK: parseInt(e.target.value, 10) || 4 })}
                      className="vitoz-input"
                    />
                  </div>
                )}

                {selectedNode.data.nodeType === "action" && (
                  <>
                    <div>
                      <label htmlFor="wf-action-key" className="vitoz-label">
                        Set Session Variable Key
                      </label>
                      <input
                        id="wf-action-key"
                        value={String(selectedNode.data.setVariableKey || "")}
                        onChange={(e) => updateNodeData({ setVariableKey: e.target.value })}
                        className="vitoz-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="wf-action-val" className="vitoz-label">
                        Variable Value
                      </label>
                      <input
                        id="wf-action-val"
                        value={String(selectedNode.data.setVariableValue || "")}
                        onChange={(e) => updateNodeData({ setVariableValue: e.target.value })}
                        className="vitoz-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="wf-action-hook" className="vitoz-label">
                        Local Webhook URL (localhost only)
                      </label>
                      <input
                        id="wf-action-hook"
                        placeholder="http://127.0.0.1:9000/hook"
                        value={String(selectedNode.data.webhookUrl || "")}
                        onChange={(e) => updateNodeData({ webhookUrl: e.target.value })}
                        className="vitoz-input vitoz-mono"
                      />
                    </div>
                  </>
                )}

                {selectedNode.data.nodeType !== "start" && (
                  <button
                    type="button"
                    onClick={() => {
                      setNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
                      setEdges((prev) => prev.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id));
                      setSelectedNodeId(null);
                    }}
                    className="vitoz-btn vitoz-btn-danger w-full"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Node
                  </button>
                )}
              </div>
            )}

            {selectedEdge && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="wf-edge-label" className="vitoz-label">
                    Edge Label
                  </label>
                  <input
                    id="wf-edge-label"
                    value={String(selectedEdge.label || "")}
                    onChange={(e) => updateEdgeData({}, e.target.value)}
                    className="vitoz-input"
                  />
                </div>
                <div>
                  <label htmlFor="wf-edge-cond" className="vitoz-label">
                    Routing Condition
                  </label>
                  <select
                    id="wf-edge-cond"
                    value={String((selectedEdge.data as any)?.conditionType || "always")}
                    onChange={(e) => updateEdgeData({ conditionType: e.target.value })}
                    className="vitoz-select"
                  >
                    <option value="always">Always Follow</option>
                    <option value="contains">Message Contains Keywords (comma-separated)</option>
                    <option value="regex">Message Matches Regex</option>
                    <option value="var_exists">Session Variable Exists</option>
                    <option value="var_missing">Session Variable Missing</option>
                    <option value="default">Default / Fallback Branch</option>
                  </select>
                </div>
                {["contains", "regex", "var_exists", "var_missing"].includes(
                  String((selectedEdge.data as any)?.conditionType || "")
                ) && (
                  <div>
                    <label htmlFor="wf-edge-val" className="vitoz-label">
                      Condition Value
                    </label>
                    <input
                      id="wf-edge-val"
                      placeholder="e.g. pricing,refund,hours or email"
                      value={String((selectedEdge.data as any)?.conditionValue || "")}
                      onChange={(e) => updateEdgeData({ conditionValue: e.target.value })}
                      className="vitoz-input vitoz-mono"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEdges((prev) => prev.filter((e) => e.id !== selectedEdge.id));
                    setSelectedEdgeId(null);
                  }}
                  className="vitoz-btn vitoz-btn-danger w-full"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Edge
                </button>
              </div>
            )}

            {!selectedNode && !selectedEdge && (
              <div className="vitoz-empty">
                Click any node to configure its prompt, template, or extractor — or click any edge to set conditional routing rules.
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
