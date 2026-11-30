import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Bot as BotIcon,
  Brain,
  Cpu,
  GitBranch,
  Mic,
  Plus,
  RefreshCw,
  Sliders,
  Volume2,
} from "lucide-react";
import { api } from "./api";
import type { Bot, SystemStatus } from "./types";
import { BotStudioPage } from "./pages/BotStudioPage";
import { VoiceConfigPage } from "./pages/VoiceConfigPage";
import { KnowledgeBasePage } from "./pages/KnowledgeBasePage";
import { WorkflowBuilderPage } from "./pages/WorkflowBuilderPage";
import { HistoryMemoryPage } from "./pages/HistoryMemoryPage";
import { PlaygroundPage } from "./pages/PlaygroundPage";

type TabId = "playground" | "studio" | "voice" | "knowledge" | "workflows" | "history";

export default function App() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [selectedBotId, setSelectedBotId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<TabId>("playground");
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = async () => {
    try {
      setError("");
      const [botList, sys] = await Promise.all([api.listBots(), api.getStatus()]);
      setBots(botList);
      setStatus(sys);
      if (botList.length > 0 && !botList.some((b) => b.id === selectedBotId)) {
        setSelectedBotId(botList[0].id);
      }
    } catch (err: any) {
      setError(err.message || "Unable to connect to local FastAPI backend on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedBot = bots.find((b) => b.id === selectedBotId) || bots[0] || null;

  const handleCreateBot = async () => {
    const name = window.prompt("Enter a name for your new AI Voice Bot:", "My Custom Voice Bot");
    if (!name || !name.trim()) return;
    const created = await api.createBot({
      name: name.trim(),
      description: "Custom local AI voice assistant",
    });
    setBots((prev) => [...prev, created]);
    setSelectedBotId(created.id);
    setActiveTab("studio");
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<any> }> = [
    { id: "playground", label: "Voice Playground", icon: Mic },
    { id: "studio", label: "Bot & Prompts", icon: Sliders },
    { id: "voice", label: "Voice & STT/TTS", icon: Volume2 },
    { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
    { id: "workflows", label: "Visual Workflows", icon: GitBranch },
    { id: "history", label: "History & Memory", icon: Brain },
  ];

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-slate-800/90 bg-slate-950 flex flex-col">
        <div className="p-4 border-b border-slate-800/90">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-lg">
              <BotIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">VoiceForge Local</div>
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                100% Free · Open Source
              </div>
            </div>
          </div>
        </div>

        {/* Bot Selector */}
        <div className="p-3 border-b border-slate-800/90 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Active Bot</span>
            <button
              onClick={handleCreateBot}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> New Bot
            </button>
          </div>
          <select
            value={selectedBot?.id || ""}
            onChange={(e) => setSelectedBotId(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white font-medium"
          >
            {bots.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Local AI Status Footer */}
        <div className="p-3 border-t border-slate-800/90 space-y-2 text-[11px]">
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold">
              <Cpu className="w-3.5 h-3.5 text-indigo-400" /> Local Engine
            </span>
            <button onClick={loadAll} className="hover:text-white cursor-pointer" title="Refresh status">
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Ollama LLM</span>
              <span className={status?.ollama.available ? "text-emerald-400 font-semibold" : "text-amber-400"}>
                {status?.ollama.available ? "Online" : "Offline Fallback"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Voice I/O</span>
              <span className="text-emerald-400">WebSpeech Ready</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Database</span>
              <span className="text-slate-300">SQLite Local</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-400">
            Connecting to local AI Voice Bot backend...
          </div>
        ) : error ? (
          <div className="p-8 max-w-xl mx-auto">
            <div className="p-5 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 space-y-2 text-sm">
              <p className="font-bold">Backend Not Reachable</p>
              <p className="text-xs">{error}</p>
              <button
                onClick={loadAll}
                className="mt-2 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          </div>
        ) : !selectedBot ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
            <p className="text-sm">No bots yet.</p>
            <button
              onClick={handleCreateBot}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
            >
              Create Your First Voice Bot
            </button>
          </div>
        ) : (
          <>
            {activeTab === "playground" && <PlaygroundPage bot={selectedBot} />}
            {activeTab === "studio" && (
              <BotStudioPage
                bot={selectedBot}
                status={status}
                onBotUpdated={(updated) => setBots((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))}
                onBotCloned={(cloned) => {
                  setBots((prev) => [...prev, cloned]);
                  setSelectedBotId(cloned.id);
                }}
                onBotDeleted={(deletedId) => {
                  const remaining = bots.filter((b) => b.id !== deletedId);
                  setBots(remaining);
                  setSelectedBotId(remaining[0]?.id || "");
                }}
              />
            )}
            {activeTab === "voice" && (
              <VoiceConfigPage
                bot={selectedBot}
                status={status}
                onBotUpdated={(updated) => setBots((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))}
              />
            )}
            {activeTab === "knowledge" && <KnowledgeBasePage bot={selectedBot} />}
            {activeTab === "workflows" && <WorkflowBuilderPage bot={selectedBot} />}
            {activeTab === "history" && <HistoryMemoryPage bot={selectedBot} />}
          </>
        )}
      </main>
    </div>
  );
}
