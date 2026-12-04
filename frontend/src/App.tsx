import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  Brain,
  Check,
  Cpu,
  GitBranch,
  Menu,
  Mic,
  Moon,
  Plus,
  RefreshCw,
  Sliders,
  Sun,
  Volume2,
  X,
} from "lucide-react";
import { api } from "./api";
import type { Bot, SystemStatus } from "./types";
import { useTheme } from "./utils/theme";
import { VitozLogo } from "./components/VitozLogo";
import { Modal } from "./components/Modal";
import { BotStudioPage } from "./pages/BotStudioPage";
import { VoiceConfigPage } from "./pages/VoiceConfigPage";
import { KnowledgeBasePage } from "./pages/KnowledgeBasePage";
import { WorkflowBuilderPage } from "./pages/WorkflowBuilderPage";
import { HistoryMemoryPage } from "./pages/HistoryMemoryPage";
import { PlaygroundPage } from "./pages/PlaygroundPage";

type TabId = "playground" | "studio" | "voice" | "knowledge" | "workflows" | "history";

interface PageMeta {
  id: TabId;
  num: string;
  group: "Test & Run" | "Create & Configure" | "Orchestrate & Monitor";
  eyebrow: string;
  navLabel: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PAGES: PageMeta[] = [
  {
    id: "playground",
    num: "01",
    group: "Test & Run",
    eyebrow: "TEST",
    navLabel: "Voice Playground",
    title: "Voice & Conversation Playground",
    description: "Talk via microphone or text and inspect live workflow traces, RAG matches, and latency.",
    icon: Mic,
  },
  {
    id: "studio",
    num: "02",
    group: "Create & Configure",
    eyebrow: "CREATE",
    navLabel: "Bot & Prompts",
    title: "Bot Studio & Prompt Engineering",
    description: "Shape bot identity, local LLM settings, versioned prompts, few-shot examples, and guardrails.",
    icon: Sliders,
  },
  {
    id: "voice",
    num: "03",
    group: "Create & Configure",
    eyebrow: "VOICE STACK",
    navLabel: "Voice & Speech",
    title: "Voice, STT & TTS Stack",
    description: "Select speech synthesis & transcription engines, tune vocal delivery, and manage pronunciations.",
    icon: Volume2,
  },
  {
    id: "knowledge",
    num: "04",
    group: "Create & Configure",
    eyebrow: "KNOWLEDGE",
    navLabel: "Knowledge Base",
    title: "Local Knowledge Base (RAG)",
    description: "Upload documents, inspect indexed chunks, and validate hybrid vector + lexical search.",
    icon: BookOpen,
  },
  {
    id: "workflows",
    num: "05",
    group: "Orchestrate & Monitor",
    eyebrow: "ORCHESTRATE",
    navLabel: "Workflow Builder",
    title: "Visual Workflow Orchestration",
    description: "Design deterministic conversational graphs, slot extractors, actions, and conditional branches.",
    icon: GitBranch,
  },
  {
    id: "history",
    num: "06",
    group: "Orchestrate & Monitor",
    eyebrow: "MONITOR",
    navLabel: "History & Memory",
    title: "Session Telemetry & Memory",
    description: "Review recorded transcripts, turn latency metrics, and extracted long-term user facts.",
    icon: Brain,
  },
];

const NAV_GROUPS: Array<PageMeta["group"]> = [
  "Test & Run",
  "Create & Configure",
  "Orchestrate & Monitor",
];

interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [bots, setBots] = useState<Bot[]>([]);
  const [selectedBotId, setSelectedBotId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<TabId>("playground");
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Responsive drawer, desktop sidebar collapse, & notifications dropdown
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<Record<string, boolean>>({});

  // Create Bot Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newBotName, setNewBotName] = useState("");
  const [newBotDesc, setNewBotDesc] = useState("");
  const [creatingBot, setCreatingBot] = useState(false);

  // Global Toast
  const [globalToast, setGlobalToast] = useState("");

  const notifRef = useRef<HTMLDivElement>(null);

  const showGlobalToast = (msg: string) => {
    setGlobalToast(msg);
    window.setTimeout(() => setGlobalToast(""), 2800);
  };

  const loadAll = async (notify = false) => {
    try {
      setError("");
      const [botList, sys] = await Promise.all([api.listBots(), api.getStatus()]);
      setBots(botList);
      setStatus(sys);
      if (botList.length > 0 && !botList.some((b) => b.id === selectedBotId)) {
        setSelectedBotId(botList[0].id);
      }
      if (notify) showGlobalToast("Runtime status refreshed.");
    } catch (err: any) {
      setError(err.message || "Unable to connect to local FastAPI backend on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notifOpen]);

  const selectedBot = bots.find((b) => b.id === selectedBotId) || bots[0] || null;
  const activePage = PAGES.find((p) => p.id === activeTab) || PAGES[0];

  const notifications: AppNotification[] = useMemo(() => {
    const items: AppNotification[] = [];
    if (status) {
      items.push({
        id: "ollama-state",
        title: status.ollama.available ? "Ollama Local LLM Connected" : "Offline Fallback Mode Active",
        body: status.ollama.available
          ? `${status.ollama.models.length} local model(s) ready at ${status.ollama.url}.`
          : "Ollama is not running locally. Guardrails, visual workflows, and lexical RAG remain fully operational.",
        time: "Live",
        unread: !readNotifIds["ollama-state"],
      });
      items.push({
        id: "workspace-summary",
        title: "Local SQLite Workspace Synced",
        body: `${status.stats.bots} bots · ${status.stats.documents} knowledge docs · ${status.stats.conversations} sessions · ${status.stats.memories} memories.`,
        time: "Local",
        unread: !readNotifIds["workspace-summary"],
      });
    }
    return items;
  }, [status, readNotifIds]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    const next: Record<string, boolean> = {};
    notifications.forEach((n) => {
      next[n.id] = true;
    });
    setReadNotifIds(next);
  };

  const openCreateBotModal = () => {
    setNewBotName("");
    setNewBotDesc("Custom local AI voice assistant");
    setCreateModalOpen(true);
  };

  const handleCreateBotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBotName.trim() || creatingBot) return;
    setCreatingBot(true);
    try {
      const created = await api.createBot({
        name: newBotName.trim(),
        description: newBotDesc.trim() || "Custom local AI voice assistant",
      });
      setBots((prev) => [...prev, created]);
      setSelectedBotId(created.id);
      setActiveTab("studio");
      setCreateModalOpen(false);
      showGlobalToast(`Created bot "${created.name}".`);
    } catch (err: any) {
      showGlobalToast(`Failed to create bot: ${err.message}`);
    } finally {
      setCreatingBot(false);
    }
  };

  const handleNavSelect = (tabId: TabId) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
  };

  const renderSidebar = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Brand Block (click logo to collapse/close sidebar) */}
      <div
        className="px-4 py-4 flex items-center justify-between gap-2"
        style={{ borderBottom: "1px solid var(--border)", minHeight: "68px" }}
      >
        <button
          type="button"
          onClick={() => (isMobileDrawer ? setMobileNavOpen(false) : setSidebarOpen(false))}
          aria-label="Collapse navigation menu"
          aria-expanded={isMobileDrawer ? mobileNavOpen : sidebarOpen}
          title="Click to close sidebar"
          className="text-left cursor-pointer rounded-md p-1 -m-1 transition hover:bg-[var(--surface-muted)]"
          style={{ background: "transparent", border: "none" }}
        >
          <VitozLogo />
        </button>
        {isMobileDrawer && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="vitoz-icon-btn"
            style={{ width: 32, height: 32 }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Active Bot Switcher */}
      <div
        className="p-3.5 space-y-2"
        style={{ borderBottom: "1px solid var(--border)", backgroundColor: "var(--surface-tinted)" }}
      >
        <div className="flex items-center justify-between">
          <label
            htmlFor={isMobileDrawer ? "mobile-bot-select" : "sidebar-bot-select"}
            className="vitoz-mono text-[10px] font-medium uppercase tracking-wider"
            style={{ color: "var(--text-subtle)" }}
          >
            Active Voice Agent
          </label>
          {selectedBot && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selectedBot.avatar_color || "var(--primary)" }}
              aria-hidden="true"
            />
          )}
        </div>
        <select
          id={isMobileDrawer ? "mobile-bot-select" : "sidebar-bot-select"}
          value={selectedBot?.id || ""}
          onChange={(e) => setSelectedBotId(e.target.value)}
          className="vitoz-select text-[12.5px] font-medium"
          style={{ height: "35px" }}
        >
          {bots.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        {selectedBot && (
          <div className="flex items-center justify-between text-[11px] pt-0.5" style={{ color: "var(--text-subtle)" }}>
            <span className="vitoz-mono truncate">{selectedBot.llm_model}</span>
            <span className="truncate max-w-[110px]">{selectedBot.voice_config.tts_engine.replace("_", " ")}</span>
          </div>
        )}
      </div>

      {/* Numbered Lifecycle Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-4 overflow-y-auto">
        {NAV_GROUPS.map((group) => (
          <div key={group} className="space-y-1">
            <div
              className="px-2 pb-1 vitoz-mono text-[10px] font-medium uppercase tracking-wider"
              style={{ color: "var(--text-faint)" }}
            >
              {group}
            </div>
            {PAGES.filter((p) => p.group === group).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavSelect(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`vitoz-nav-item ${active ? "vitoz-nav-item-active" : ""}`}
                >
                  <span className="vitoz-nav-num">{item.num}</span>
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.navLabel}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Local Runtime Status Card */}
      <div className="p-3.5 space-y-2" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--heading)" }}>
            <Cpu className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} />
            Local Runtime
          </span>
          <button
            type="button"
            onClick={() => loadAll(true)}
            className="vitoz-btn-ghost p-1 rounded cursor-pointer"
            title="Refresh engine status"
            aria-label="Refresh engine status"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="vitoz-surface-muted p-2.5 space-y-1.5 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--text-subtle)" }}>LLM Engine</span>
            <span className="flex items-center gap-1.5 font-medium" style={{ color: "var(--heading)" }}>
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: status?.ollama.available ? "var(--success)" : "var(--primary)" }}
              />
              {status?.ollama.available ? "Ollama Live" : "Local Fallback"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--text-subtle)" }}>Speech I/O</span>
            <span className="flex items-center gap-1.5 font-medium" style={{ color: "var(--success)" }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: "var(--success)" }} />
              Ready
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--text-subtle)" }}>Database</span>
            <span className="vitoz-mono text-[10.5px]" style={{ color: "var(--heading)" }}>
              SQLite WAL
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}>
      <a href="#main-content" className="vitoz-skip-link">
        Skip to main content
      </a>

      {/* Desktop Sticky Sidebar (collapsible via top-left Vitoz logo) */}
      {sidebarOpen && (
        <aside
          id="vitoz-sidebar"
          aria-label="Sidebar"
          className="hidden lg:flex lg:flex-col w-[252px] shrink-0 sticky top-0 h-screen"
          style={{
            backgroundColor: "var(--surface)",
            borderRight: "1px solid var(--border)",
          }}
        >
          {renderSidebar(false)}
        </aside>
      )}

      {/* Mobile / Tablet Off-Canvas Sidebar Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0"
            style={{ backgroundColor: "var(--overlay)" }}
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            className="relative z-10 w-[272px] max-w-[85vw] h-full flex flex-col"
            style={{
              backgroundColor: "var(--surface)",
              borderRight: "1px solid var(--border)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Right Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Editorial Top Header */}
        <header
          className="sticky top-0 z-30 px-4 sm:px-6 py-3 flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--surface)",
            borderBottom: "1px solid var(--border)",
            minHeight: "68px",
          }}
        >
          {/* Left Zone: Collapsed Logo Toggle / Mobile Menu + Eyebrow + Newsreader Title */}
          <div className="flex items-center gap-3 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={false}
                aria-controls="vitoz-sidebar"
                title="Click to open sidebar"
                className="hidden lg:inline-flex items-center cursor-pointer rounded-md p-1.5 -ml-1 transition hover:bg-[var(--surface-muted)] shrink-0"
                style={{ background: "transparent", border: "1px solid var(--border)" }}
              >
                <VitozLogo compact />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              aria-haspopup="true"
              aria-expanded={mobileNavOpen}
              aria-controls="vitoz-sidebar"
              className="vitoz-icon-btn lg:hidden shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="vitoz-eyebrow hidden sm:inline-flex">{activePage.eyebrow}</span>
                <h1 className="vitoz-display text-[21px] sm:text-[24px] truncate">{activePage.title}</h1>
              </div>
              <p
                className="text-[12.5px] truncate mt-0.5 hidden md:block"
                style={{ color: "var(--text-subtle)" }}
              >
                {activePage.description}
              </p>
            </div>
          </div>

          {/* Right Zone: Primary CTA + System Status Bell + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateBotModal}
              className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Voice Bot</span>
            </button>

            {/* Notifications / Runtime Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="System status notifications"
                aria-haspopup="menu"
                aria-expanded={notifOpen}
                className="vitoz-icon-btn"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 flex items-center justify-center text-[10px] font-bold text-white rounded-full"
                    style={{ backgroundColor: "var(--primary)" }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="menu"
                  aria-label="System notifications"
                  className="vitoz-dropdown absolute right-0 mt-2 w-[320px] max-w-[90vw]"
                >
                  <div
                    className="px-3.5 py-2.5 flex items-center justify-between"
                    style={{ borderBottom: "1px solid var(--border)" }}
                  >
                    <span className="text-[13px] font-semibold" style={{ color: "var(--heading)" }}>
                      Platform Status {unreadCount > 0 ? `(${unreadCount})` : ""}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-[11.5px] font-semibold cursor-pointer flex items-center gap-1"
                        style={{ color: "var(--primary)", background: "none", border: "none", padding: 0 }}
                      >
                        <Check className="w-3 h-3" /> Mark read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-[12px] text-center" style={{ color: "var(--text-subtle)" }}>
                        No active notifications.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className="px-3.5 py-3 transition"
                          style={{
                            borderBottom: "1px solid var(--border)",
                            backgroundColor: n.unread ? "var(--primary-soft)" : "transparent",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-semibold" style={{ color: "var(--heading)" }}>
                              {n.title}
                            </span>
                            <span className="vitoz-mono text-[10px]" style={{ color: "var(--text-subtle)" }}>
                              {n.time}
                            </span>
                          </div>
                          <p className="text-[12px] mt-1 leading-snug m-0" style={{ color: "var(--text-subtle)" }}>
                            {n.body}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="px-3.5 py-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        loadAll(true);
                        setNotifOpen(false);
                      }}
                      className="text-[12px] font-semibold cursor-pointer"
                      style={{ color: "var(--primary)", background: "none", border: "none", padding: 0 }}
                    >
                      Refresh Status
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="vitoz-icon-btn"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Content Workspace */}
        <main id="main-content" className="flex-1 min-w-0 p-4 sm:p-6">
          <div key={activeTab} className="max-w-[1320px] w-full mx-auto vitoz-animate-in">
            {loading ? (
              <div className="vitoz-card p-10 flex flex-col items-center justify-center gap-2 text-center">
                <span className="vitoz-eyebrow vitoz-eyebrow-violet">INITIALIZING</span>
                <div className="vitoz-display text-[22px] mt-1">Connecting to Vitoz Local Runtime...</div>
                <p className="text-[13px] m-0" style={{ color: "var(--text-subtle)" }}>
                  Loading voice bots, speech engines, and local SQLite workspace from port 8000.
                </p>
              </div>
            ) : error ? (
              <div className="vitoz-card p-6 max-w-xl mx-auto">
                <div className="vitoz-alert vitoz-alert-danger flex-col items-start gap-2">
                  <div>
                    <div className="text-[14px] font-semibold">Backend Not Reachable</div>
                    <p className="text-[12.5px] mt-1 m-0">{error}</p>
                  </div>
                  <button type="button" onClick={() => loadAll()} className="vitoz-btn vitoz-btn-primary vitoz-btn-sm mt-1">
                    Retry Connection
                  </button>
                </div>
              </div>
            ) : !selectedBot ? (
              <div className="vitoz-card p-10 max-w-xl mx-auto">
                <div className="vitoz-empty space-y-3">
                  <span className="vitoz-eyebrow vitoz-eyebrow-violet">GET STARTED</span>
                  <h2 className="vitoz-display text-[24px]">Create your first AI Voice Bot</h2>
                  <p className="text-[13px] max-w-md mx-auto">
                    Configure a persona, upload knowledge documents, design a visual workflow, and talk to it locally.
                  </p>
                  <button type="button" onClick={openCreateBotModal} className="vitoz-btn vitoz-btn-primary">
                    <Plus className="w-4 h-4" /> Create Voice Bot
                  </button>
                </div>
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
                {activeTab === "workflows" && <WorkflowBuilderPage bot={selectedBot} theme={theme} />}
                {activeTab === "history" && <HistoryMemoryPage bot={selectedBot} />}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Create Bot Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create New Voice Bot"
        description="Launch a new AI voice agent with its own prompt, voice profile, knowledge base, and workflow."
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-bot-form"
              disabled={creatingBot || !newBotName.trim()}
              className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
            >
              {creatingBot ? "Creating..." : "Create Bot"}
            </button>
          </>
        }
      >
        <form id="create-bot-form" onSubmit={handleCreateBotSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="new-bot-name" className="vitoz-label">
              Bot Name <span style={{ color: "var(--danger)" }}>*</span>
            </label>
            <input
              id="new-bot-name"
              required
              placeholder="e.g. Support Desk Assistant"
              value={newBotName}
              onChange={(e) => setNewBotName(e.target.value)}
              className="vitoz-input"
            />
          </div>
          <div>
            <label htmlFor="new-bot-desc" className="vitoz-label">
              Description
            </label>
            <input
              id="new-bot-desc"
              placeholder="Short summary of what this voice bot handles"
              value={newBotDesc}
              onChange={(e) => setNewBotDesc(e.target.value)}
              className="vitoz-input"
            />
          </div>
        </form>
      </Modal>

      {/* Non-blocking Toast */}
      {globalToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-[13px] font-medium vitoz-animate-in"
          style={{
            backgroundColor: "var(--toast-bg)",
            border: "1px solid var(--toast-border)",
            color: "var(--toast-text)",
            borderRadius: "var(--radius-sm)",
            boxShadow: "var(--shadow-lg)",
          }}
        >
          {globalToast}
        </div>
      )}
    </div>
  );
}
