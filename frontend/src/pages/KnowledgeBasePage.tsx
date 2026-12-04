import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, FileText, Search, Trash2, Upload } from "lucide-react";
import { api } from "../api";
import type { Bot, KnowledgeChunk, KnowledgeDoc } from "../types";

interface Props {
  bot: Bot;
}

export const KnowledgeBasePage: React.FC<Props> = ({ bot }) => {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [uploading, setUploading] = useState(false);

  // Paste text form
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  // Test RAG search
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<KnowledgeChunk[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const refresh = () => {
    api.listKnowledge(bot.id).then(setDocs).catch(() => {});
  };

  useEffect(() => {
    refresh();
    setSelectedDocId(null);
    setChunks([]);
    setSearchResults([]);
    setHasSearched(false);
  }, [bot.id]);

  const totalChunks = useMemo(() => docs.reduce((sum, d) => sum + (d.chunk_count || 0), 0), [docs]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMessage("");
    setIsError(false);
    try {
      await api.uploadKnowledgeFile(bot.id, file);
      refresh();
      setMessage(`Indexed "${file.name}" successfully.`);
    } catch (err: any) {
      setIsError(true);
      setMessage(`Upload error: ${err.message}`);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleAddText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setUploading(true);
    setIsError(false);
    try {
      await api.addKnowledgeText(bot.id, title.trim(), content.trim());
      setTitle("");
      setContent("");
      refresh();
      setMessage("Text knowledge indexed!");
    } finally {
      setUploading(false);
    }
  };

  const handleSelectDoc = async (docId: string) => {
    setSelectedDocId(docId);
    const list = await api.listChunks(docId);
    setChunks(list);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    const res = await api.searchKnowledge(bot.id, query.trim(), 5);
    setSearchResults(res.results);
    setHasSearched(true);
  };

  return (
    <div className="space-y-5">
      {/* Real Knowledge KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Connected Sources
          </div>
          <div className="vitoz-display text-[32px] mt-1">{docs.length}</div>
          <div className="vitoz-helper mt-0.5">Documents indexed for {bot.name}</div>
        </div>
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Searchable Chunks
          </div>
          <div className="vitoz-display text-[32px] mt-1">{totalChunks}</div>
          <div className="vitoz-helper mt-0.5">Stored locally in SQLite</div>
        </div>
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Retrieval Engine
          </div>
          <div className="flex items-center gap-2 mt-2">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--success)" }} />
            <span className="text-[16px] font-semibold" style={{ color: "var(--heading)" }}>
              Hybrid Local RAG
            </span>
          </div>
          <div className="vitoz-helper mt-1">Dense vectors + offline lexical scoring</div>
        </div>
      </div>

      {message && (
        <div className={`vitoz-alert ${isError ? "vitoz-alert-danger" : "vitoz-alert-success"}`} role="status">
          <span>{message}</span>
        </div>
      )}

      {/* Upload + Quick Paste */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="vitoz-card flex flex-col">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title flex items-center gap-2">
                <Upload className="w-4 h-4" style={{ color: "var(--primary)" }} />
                Upload Document File
              </h2>
              <p className="vitoz-card-subtitle">Supported formats: .pdf, .docx, .txt, .md, .csv, .json</p>
            </div>
          </div>
          <div className="vitoz-card-body flex-1 flex flex-col justify-center">
            <label
              className="flex flex-col items-center justify-center p-9 cursor-pointer transition text-center hover:border-[var(--primary)]"
              style={{
                border: "1.5px dashed var(--border-strong)",
                borderRadius: "var(--radius-md)",
                backgroundColor: "var(--surface-tinted)",
              }}
            >
              <div
                className="w-11 h-11 rounded-lg flex items-center justify-center mb-3"
                style={{ backgroundColor: "var(--primary-soft)", color: "var(--primary)", border: "1px solid var(--primary-border)" }}
              >
                <Upload className="w-5 h-5" />
              </div>
              <span className="text-[13.5px] font-semibold" style={{ color: "var(--heading)" }}>
                {uploading ? "Indexing document..." : "Click to choose a file from your computer"}
              </span>
              <span className="vitoz-helper mt-1">100% local parsing — documents never leave your machine</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.json"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>
        </section>

        <section className="vitoz-card">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title flex items-center gap-2">
                <BookOpen className="w-4 h-4" style={{ color: "var(--primary)" }} />
                Quick Paste Knowledge
              </h2>
              <p className="vitoz-card-subtitle">Paste FAQs, SOPs, or policies directly into the local index.</p>
            </div>
          </div>
          <form onSubmit={handleAddText} className="vitoz-card-body space-y-3">
            <div>
              <label htmlFor="kb-title" className="vitoz-label">
                Document Title
              </label>
              <input
                id="kb-title"
                placeholder="e.g. Company_FAQ.md"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="vitoz-input"
              />
            </div>
            <div>
              <label htmlFor="kb-content" className="vitoz-label">
                Content
              </label>
              <textarea
                id="kb-content"
                rows={4}
                placeholder="Paste policies, FAQs, product specs, or notes here..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="vitoz-textarea"
              />
            </div>
            <button
              type="submit"
              disabled={uploading || !title.trim() || !content.trim()}
              className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
            >
              {uploading ? "Indexing..." : "Index Text into Knowledge Base"}
            </button>
          </form>
        </section>
      </div>

      {/* Documents & Chunk Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="vitoz-card flex flex-col">
          <div className="vitoz-card-header">
            <h2 className="vitoz-card-title">Indexed Documents</h2>
            <span className="vitoz-pill vitoz-pill-neutral">{docs.length}</span>
          </div>
          <div className="vitoz-card-body">
            {docs.length === 0 ? (
              <div className="vitoz-empty">No documents uploaded for this bot yet.</div>
            ) : (
              <div className="vitoz-table-wrap max-h-80 overflow-y-auto">
                <table className="vitoz-table">
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Status</th>
                      <th>Chunks</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((doc) => {
                      const active = selectedDocId === doc.id;
                      return (
                        <tr
                          key={doc.id}
                          onClick={() => handleSelectDoc(doc.id)}
                          className="cursor-pointer"
                          style={{
                            backgroundColor: active ? "var(--primary-soft)" : undefined,
                          }}
                        >
                          <td>
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 shrink-0" style={{ color: "var(--primary)" }} />
                              <div className="min-w-0">
                                <div className="font-medium truncate" style={{ color: "var(--heading)" }}>
                                  {doc.filename}
                                </div>
                                <div className="vitoz-mono text-[10px] uppercase" style={{ color: "var(--text-subtle)" }}>
                                  {doc.file_type}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="vitoz-pill vitoz-pill-success">
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: "var(--success)" }} />
                              Connected
                            </span>
                          </td>
                          <td className="vitoz-mono text-[12px]">{doc.chunk_count}</td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await api.deleteKnowledge(doc.id);
                                if (selectedDocId === doc.id) {
                                  setSelectedDocId(null);
                                  setChunks([]);
                                }
                                refresh();
                              }}
                              aria-label={`Delete ${doc.filename}`}
                              className="vitoz-btn vitoz-btn-danger vitoz-btn-sm"
                              style={{ height: 28, padding: "0 8px" }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="vitoz-card flex flex-col">
          <div className="vitoz-card-header">
            <h2 className="vitoz-card-title">Chunk Inspector</h2>
            {chunks.length > 0 && <span className="vitoz-pill vitoz-pill-violet">{chunks.length} chunks</span>}
          </div>
          <div className="vitoz-card-body space-y-2.5 max-h-80 overflow-y-auto">
            {chunks.map((c) => (
              <div key={c.id || c.chunk_index} className="vitoz-surface-muted p-3 text-[12.5px] space-y-1.5">
                <span className="vitoz-pill vitoz-pill-violet vitoz-mono text-[10px]">
                  CHUNK #{c.chunk_index + 1}
                </span>
                <p className="whitespace-pre-wrap m-0 leading-relaxed" style={{ color: "var(--text)" }}>
                  {c.content}
                </p>
              </div>
            ))}
            {chunks.length === 0 && (
              <div className="vitoz-empty">Select any document on the left to inspect its indexed chunks.</div>
            )}
          </div>
        </section>
      </div>

      {/* Test Hybrid Retrieval */}
      <section className="vitoz-card">
        <div className="vitoz-card-header">
          <div>
            <h2 className="vitoz-card-title flex items-center gap-2">
              <Search className="w-4 h-4" style={{ color: "var(--primary)" }} />
              Validate Knowledge Retrieval
            </h2>
            <p className="vitoz-card-subtitle">
              Test a sample question to preview which document chunks score highest.
            </p>
          </div>
        </div>
        <div className="vitoz-card-body space-y-4">
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
            <input
              aria-label="Search query"
              placeholder="Ask a question to preview which document chunks the bot will retrieve..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="vitoz-input flex-1"
            />
            <button type="submit" disabled={!query.trim()} className="vitoz-btn vitoz-btn-primary" style={{ height: 38 }}>
              <Search className="w-3.5 h-3.5" /> Test Search
            </button>
          </form>
          {hasSearched && searchResults.length === 0 && (
            <div className="vitoz-empty">No matching chunks found for "{query}".</div>
          )}
          {searchResults.length > 0 && (
            <div className="space-y-2.5">
              {searchResults.map((r, idx) => {
                const pct = Math.min(100, Math.round((r.score || 0) * 100));
                return (
                  <div key={idx} className="vitoz-surface-muted p-3.5 text-[12.5px] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold" style={{ color: "var(--heading)" }}>
                        {r.filename}
                      </span>
                      <span className="vitoz-pill vitoz-pill-success vitoz-mono">Score: {r.score}</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--border)" }}>
                      <div className="h-full rounded-full" style={{ width: `${Math.max(8, pct)}%`, backgroundColor: "var(--success)" }} />
                    </div>
                    <p className="m-0 leading-relaxed" style={{ color: "var(--text)" }}>
                      {r.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
