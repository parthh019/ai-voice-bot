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

const NODE_COLORS: Record<string, string> = {
  start: "border-emerald-500 bg-emerald-950/80 text-emerald-200",
  condition: "border-amber-500 bg-amber-950/80 text-amber-200",
  rag: "border-sky-500 bg-sky-950/80 text-sky-200",
  extract: "border-purple-500 bg-purple-950/80 text-purple-200",
  action: "border-orange-500 bg-orange-950/80 text-orange-200",
  conversation: "border-indigo-500 bg-indigo-950/80 text-indigo-200",
  static_speak: "border-teal-500 bg-teal-950/80 text-teal-200",
  end: "border-rose-500 bg-rose-950/80 text-rose-200",
};

const StudioNode: React.FC<NodeProps> = ({ data, selected }) => {
  const ntype = String(data.nodeType || "conversation");
  const color = NODE_COLORS[ntype] || NODE_COLORS.conversation;
  return (
    <div
      className={`px-4 py-2.5 rounded-xl border-2 min-w-44 shadow-lg transition ${color} ${
        selected ? "ring-2 ring-white/80" : ""
      }`}
    >
      {ntype !== "start" && <Handle type="target" position={Position.Left} className="!bg-slate-300 !w-2.5 !h-2.5" />}
      <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">{ntype}</div>
      <div className="text-xs font-semibold text-white mt-0.5">{String(data.label || ntype)}</div>
      {ntype !== "end" && <Handle type="source" position={Position.Right} className="!bg-slate-300 !w-2.5 !h-2.5" />}
    </div>
  );
};

const nodeTypes = { studioNode: StudioNode };

const PALETTE = [
  { type: "condition", label: "Condition Router" },
  { type: "rag", label: "RAG Knowledge" },
  { type: "extract", label: "Extract Variable" },
  { type: "action", label: "Action / Webhook" },
  { type: "conversation", label: "AI Conversation" },
  { type: "static_speak", label: "Static Speak" },
  { type: "end", label: "End Call" },
];

interface Props {
  bot: Bot;
}

export const WorkflowBuilderPage: React.FC<Props> = ({ bot }) => {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [activeWf, setActiveWf] = useState<WorkflowItem | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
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
    if (!activeWf) return;
    const updated = await api.updateWorkflow(activeWf.id, {
      name: activeWf.name,
      description: activeWf.description,
      graph: { nodes, edges },
      is_active: true,
    });
    setActiveWf(updated);
    setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : { ...w, is_active: false })));
    setToast(`Saved "${updated.name}" (v${updated.version}) and set active!`);
    setTimeout(() => setToast(""), 2600);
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
    <div className="h-[calc(100vh-1rem)] flex flex-col p-4 gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <GitBranch className="w-5 h-5 text-indigo-400" />
          <div>
            <h1 className="text-base font-bold text-white">Visual Workflow Builder</h1>
            <p className="text-xs text-slate-400">Drag nodes, connect branches, set routing conditions, and save live without touching code.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeWf?.id || ""}
            onChange={(e) => {
              const wf = workflows.find((w) => w.id === e.target.value) || null;
              setActiveWf(wf);
              setNodes(wf?.graph?.nodes || []);
              setEdges(wf?.graph?.edges || []);
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          >
            {workflows.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} {w.is_active ? "(Active)" : ""} · v{w.version}
              </option>
            ))}
          </select>
          <button
            onClick={handleCreateNew}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1 border border-slate-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Flow
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save & Activate
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2 rounded-lg bg-emerald-950/80 border border-emerald-700/60 text-emerald-200 text-xs">
          {toast}
        </div>
      )}

      {/* Node Palette */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mr-1">Add Node:</span>
        {PALETTE.map((item) => (
          <button
            key={item.type}
            onClick={() => addNode(item.type, item.label)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3 text-indigo-400" /> {item.label}
          </button>
        ))}
      </div>

      {/* Canvas + Inspector */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-3 min-h-0">
        <div className="lg:col-span-3 rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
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
            <Background color="#1e293b" gap={18} />
            <Controls />
            <MiniMap nodeColor="#6366f1" maskColor="rgba(2,6,23,0.75)" />
          </ReactFlow>
        </div>

        {/* Property Inspector */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 overflow-y-auto space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {selectedNode ? "Node Properties" : selectedEdge ? "Branch Condition" : "Inspector"}
          </h2>

          {selectedNode && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Label</label>
                <input
                  value={String(selectedNode.data.label || "")}
                  onChange={(e) => updateNodeData({ label: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
                />
              </div>

              {selectedNode.data.nodeType === "conversation" && (
                <div>
                  <label className="block text-slate-400 mb-1">Node Prompt Overlay</label>
                  <textarea
                    rows={5}
                    value={String(selectedNode.data.prompt || "")}
                    onChange={(e) => updateNodeData({ prompt: e.target.value })}
                    className="w-full p-2.5 rounded bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              )}

              {(selectedNode.data.nodeType === "static_speak" || selectedNode.data.nodeType === "end") && (
                <div>
                  <label className="block text-slate-400 mb-1">Spoken Template (supports {"{{var}}"})</label>
                  <textarea
                    rows={4}
                    value={String(selectedNode.data.template || "")}
                    onChange={(e) => updateNodeData({ template: e.target.value })}
                    className="w-full p-2.5 rounded bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              )}

              {selectedNode.data.nodeType === "extract" && (
                <>
                  <div>
                    <label className="block text-slate-400 mb-1">Variable Name (e.g. email, date, name, phone)</label>
                    <input
                      value={String(selectedNode.data.variableName || "")}
                      onChange={(e) => updateNodeData({ variableName: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Optional Custom Regex</label>
                    <input
                      placeholder="Leave blank for built-in smart extractor"
                      value={String(selectedNode.data.regexPattern || "")}
                      onChange={(e) => updateNodeData({ regexPattern: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                </>
              )}

              {selectedNode.data.nodeType === "rag" && (
                <div>
                  <label className="block text-slate-400 mb-1">Top-K Chunks</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={Number(selectedNode.data.topK || 4)}
                    onChange={(e) => updateNodeData({ topK: parseInt(e.target.value, 10) || 4 })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
              )}

              {selectedNode.data.nodeType === "action" && (
                <>
                  <div>
                    <label className="block text-slate-400 mb-1">Set Session Variable Key</label>
                    <input
                      value={String(selectedNode.data.setVariableKey || "")}
                      onChange={(e) => updateNodeData({ setVariableKey: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Variable Value</label>
                    <input
                      value={String(selectedNode.data.setVariableValue || "")}
                      onChange={(e) => updateNodeData({ setVariableValue: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Local Webhook URL (localhost only)</label>
                    <input
                      placeholder="http://127.0.0.1:9000/hook"
                      value={String(selectedNode.data.webhookUrl || "")}
                      onChange={(e) => updateNodeData({ webhookUrl: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                </>
              )}

              {selectedNode.data.nodeType !== "start" && (
                <button
                  onClick={() => {
                    setNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
                    setEdges((prev) => prev.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id));
                    setSelectedNodeId(null);
                  }}
                  className="w-full py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-800/60 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Node
                </button>
              )}
            </div>
          )}

          {selectedEdge && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Edge Label</label>
                <input
                  value={String(selectedEdge.label || "")}
                  onChange={(e) => updateEdgeData({}, e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Routing Condition</label>
                <select
                  value={String((selectedEdge.data as any)?.conditionType || "always")}
                  onChange={(e) => updateEdgeData({ conditionType: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white"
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
                  <label className="block text-slate-400 mb-1">Condition Value</label>
                  <input
                    placeholder="e.g. pricing,refund,hours or email"
                    value={String((selectedEdge.data as any)?.conditionValue || "")}
                    onChange={(e) => updateEdgeData({ conditionValue: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </div>
              )}
              <button
                onClick={() => {
                  setEdges((prev) => prev.filter((e) => e.id !== selectedEdge.id));
                  setSelectedEdgeId(null);
                }}
                className="w-full py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-800/60 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Edge
              </button>
            </div>
          )}

          {!selectedNode && !selectedEdge && (
            <p className="text-xs text-slate-500 leading-relaxed">
              Click any node to edit its prompt, template, or extractor settings — or click any connecting arrow to configure conditional routing rules.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
