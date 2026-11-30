import React, { useEffect, useState } from "react";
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
  const [message, setMessage] = useState("");

  const refresh = () => {
    api.listKnowledge(bot.id).then(setDocs).catch(() => {});
  };

  useEffect(() => {
    refresh();
    setSelectedDocId(null);
    setChunks([]);
    setSearchResults([]);
  }, [bot.id]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMessage("");
    try {
      await api.uploadKnowledgeFile(bot.id, file);
      refresh();
      setMessage(`Indexed "${file.name}" successfully.`);
    } catch (err: any) {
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
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-indigo-400" />
          Knowledge Base (Local RAG)
        </h1>
        <p className="text-sm text-slate-400">
          Upload PDF, DOCX, Markdown, TXT, or CSV documents. Chunks are indexed locally with hybrid vector + keyword retrieval.
        </p>
      </div>

      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-950/80 border border-emerald-700/60 text-emerald-200 text-sm">
          {message}
        </div>
      )}

      {/* Upload + Quick Paste */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Upload Document File</h2>
            <p className="text-xs text-slate-400 mt-1">Supported: .pdf, .docx, .txt, .md, .csv, .json</p>
          </div>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-8 cursor-pointer transition bg-slate-950/60">
            <Upload className="w-8 h-8 text-indigo-400 mb-2" />
            <span className="text-sm font-medium text-slate-200">
              {uploading ? "Indexing document..." : "Click to choose a file from your computer"}
            </span>
            <span className="text-xs text-slate-500 mt-1">100% local parsing — never leaves your machine</span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.csv,.json"
              onChange={handleFileChange}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>

        <form onSubmit={handleAddText} className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Quick Paste Knowledge</h2>
          <input
            placeholder="Document title (e.g. Company_FAQ.md)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <textarea
            rows={5}
            placeholder="Paste policies, FAQs, product specs, or notes here..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <button
            type="submit"
            disabled={uploading}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
          >
            Index Text into Knowledge Base
          </button>
        </form>
      </div>

      {/* Documents & Chunk Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Indexed Documents ({docs.length})
          </h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {docs.map((doc) => (
              <div
                key={doc.id}
                onClick={() => handleSelectDoc(doc.id)}
                className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition ${
                  selectedDocId === doc.id
                    ? "bg-indigo-950/60 border-indigo-500"
                    : "bg-slate-950 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div className="truncate">
                    <p className="text-sm font-medium text-slate-100 truncate">{doc.filename}</p>
                    <p className="text-[11px] text-slate-500">
                      {doc.chunk_count} chunks · {doc.file_type.toUpperCase()}
                    </p>
                  </div>
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    await api.deleteKnowledge(doc.id);
                    if (selectedDocId === doc.id) {
                      setSelectedDocId(null);
                      setChunks([]);
                    }
                    refresh();
                  }}
                  className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {docs.length === 0 && <p className="text-xs text-slate-500">No documents uploaded for this bot yet.</p>}
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Chunk Inspector {chunks.length > 0 ? `(${chunks.length})` : ""}
          </h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {chunks.map((c) => (
              <div key={c.id || c.chunk_index} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                <span className="text-[10px] font-mono text-indigo-400">CHUNK #{c.chunk_index + 1}</span>
                <p className="text-slate-300 mt-1 whitespace-pre-wrap">{c.content}</p>
              </div>
            ))}
            {chunks.length === 0 && (
              <p className="text-xs text-slate-500">Click any document on the left to inspect its indexed chunks.</p>
            )}
          </div>
        </div>
      </div>

      {/* Test Hybrid Retrieval */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Search className="w-4 h-4 text-emerald-400" /> Test Knowledge Retrieval
        </h2>
        <form onSubmit={handleSearch} className="flex gap-2.5">
          <input
            placeholder="Ask a question to preview which document chunks the bot will retrieve..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
          >
            Test Search
          </button>
        </form>
        {searchResults.length > 0 && (
          <div className="space-y-2">
            {searchResults.map((r, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-indigo-300">{r.filename}</span>
                  <span className="font-mono text-emerald-300">Score: {r.score}</span>
                </div>
                <p className="text-slate-300">{r.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
