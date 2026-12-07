"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface Highlight {
  id: string;
  page: number;
  text: string;
  color: string;
  rects: { x: number; y: number; w: number; h: number }[];
  note?: string;
}

interface Note {
  id: string;
  page: number;
  x: number;
  y: number;
  text: string;
  createdAt: string;
}

const COLORS = [
  { name: "Yellow", value: "rgba(255, 235, 59, 0.35)" },
  { name: "Green", value: "rgba(76, 175, 80, 0.3)" },
  { name: "Pink", value: "rgba(233, 30, 99, 0.25)" },
  { name: "Blue", value: "rgba(33, 150, 243, 0.25)" },
];

function getStorageKey(filename: string, type: string) {
  return `iu-docs:${filename}:${type}`;
}

export default function PdfViewer({
  url,
  filename,
}: {
  url: string;
  filename: string;
}) {
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [showToolbar, setShowToolbar] = useState(false);
  const [toolbarPos, setToolbarPos] = useState({ x: 0, y: 0 });
  const [selectedText, setSelectedText] = useState("");
  const [selectionRects, setSelectionRects] = useState<
    { page: number; rects: { x: number; y: number; w: number; h: number }[] }
  >({ page: 0, rects: [] });
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [sidePanel, setSidePanel] = useState<"none" | "highlights" | "notes">("none");

  // Load saved data
  useEffect(() => {
    const h = localStorage.getItem(getStorageKey(filename, "highlights"));
    const n = localStorage.getItem(getStorageKey(filename, "notes"));
    if (h) setHighlights(JSON.parse(h));
    else setHighlights([]);
    if (n) setNotes(JSON.parse(n));
    else setNotes([]);
    setSidePanel("none");
    setShowToolbar(false);
  }, [filename]);

  // Save highlights
  useEffect(() => {
    localStorage.setItem(
      getStorageKey(filename, "highlights"),
      JSON.stringify(highlights)
    );
  }, [highlights, filename]);

  // Save notes
  useEffect(() => {
    localStorage.setItem(
      getStorageKey(filename, "notes"),
      JSON.stringify(notes)
    );
  }, [notes, filename]);

  const handleTextSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      setShowToolbar(false);
      return;
    }

    const text = selection.toString().trim();
    setSelectedText(text);

    const range = selection.getRangeAt(0);
    const rects = Array.from(range.getClientRects());

    if (rects.length === 0) return;

    // Find which page this is on
    const pageEl = range.startContainer.parentElement?.closest(
      ".react-pdf__Page"
    );
    if (!pageEl) return;

    const pageNum = parseInt(pageEl.getAttribute("data-page-number") || "0");
    const pageRect = pageEl.getBoundingClientRect();

    const normalizedRects = rects.map((r) => ({
      x: ((r.left - pageRect.left) / pageRect.width) * 100,
      y: ((r.top - pageRect.top) / pageRect.height) * 100,
      w: (r.width / pageRect.width) * 100,
      h: (r.height / pageRect.height) * 100,
    }));

    setSelectionRects({ page: pageNum, rects: normalizedRects });

    // Position toolbar above selection
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (containerRect) {
      const lastRect = rects[rects.length - 1];
      setToolbarPos({
        x: lastRect.right - containerRect.left,
        y: lastRect.bottom - containerRect.top + 8,
      });
    }

    setShowToolbar(true);
  }, []);

  useEffect(() => {
    document.addEventListener("mouseup", handleTextSelection);
    return () => document.removeEventListener("mouseup", handleTextSelection);
  }, [handleTextSelection]);

  const addHighlight = (color: string) => {
    if (!selectedText || selectionRects.rects.length === 0) return;

    const newHighlight: Highlight = {
      id: Date.now().toString(),
      page: selectionRects.page,
      text: selectedText,
      color,
      rects: selectionRects.rects,
    };

    setHighlights((prev) => [...prev, newHighlight]);
    setShowToolbar(false);
    window.getSelection()?.removeAllRanges();
  };

  const removeHighlight = (id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  };

  const addNote = (page: number, x: number, y: number) => {
    const newNote: Note = {
      id: Date.now().toString(),
      page,
      x,
      y,
      text: "",
      createdAt: new Date().toISOString(),
    };
    setNotes((prev) => [...prev, newNote]);
    setEditingNote(newNote.id);
    setNoteText("");
    setAddingNote(false);
  };

  const saveNote = (id: string) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, text: noteText } : n))
    );
    setEditingNote(null);
  };

  const removeNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (editingNote === id) setEditingNote(null);
  };

  const handlePageClick = (e: React.MouseEvent, pageNum: number) => {
    if (!addingNote) return;

    const pageEl = (e.target as HTMLElement).closest(".react-pdf__Page");
    if (!pageEl) return;

    const rect = pageEl.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    addNote(pageNum, x, y);
  };

  const pageHighlights = (pageNum: number) =>
    highlights.filter((h) => h.page === pageNum);

  const pageNotes = (pageNum: number) =>
    notes.filter((n) => n.page === pageNum);

  return (
    <div className="h-full flex">
      {/* Main viewer */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="h-10 flex items-center justify-between px-4 border-b border-[var(--border)] bg-white flex-shrink-0">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setScale((s) => Math.max(0.5, s - 0.2))}
              className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
              title="Zoom out"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
              </svg>
            </button>
            <span className="text-[11px] text-gray-400 w-10 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => setScale((s) => Math.min(3, s + 0.2))}
              className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
              title="Zoom in"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setAddingNote(!addingNote)}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                addingNote
                  ? "bg-blue-50 text-blue-600"
                  : "hover:bg-gray-100 text-gray-500"
              }`}
              title="Add note (click on page)"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
              </svg>
              <span className="text-[11px]">Note</span>
            </button>

            <div className="w-px h-4 bg-gray-200 mx-1" />

            <button
              onClick={() =>
                setSidePanel(sidePanel === "highlights" ? "none" : "highlights")
              }
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                sidePanel === "highlights"
                  ? "bg-yellow-50 text-yellow-700"
                  : "hover:bg-gray-100 text-gray-500"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42" />
              </svg>
              <span className="text-[11px]">
                {highlights.length > 0 ? highlights.length : ""}
              </span>
            </button>

            <button
              onClick={() =>
                setSidePanel(sidePanel === "notes" ? "none" : "notes")
              }
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                sidePanel === "notes"
                  ? "bg-blue-50 text-blue-600"
                  : "hover:bg-gray-100 text-gray-500"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
              <span className="text-[11px]">
                {notes.length > 0 ? notes.length : ""}
              </span>
            </button>
          </div>
        </div>

        {/* PDF */}
        <div
          ref={containerRef}
          className={`flex-1 overflow-auto bg-gray-100 relative ${
            addingNote ? "cursor-crosshair" : ""
          }`}
        >
          {/* Highlight toolbar popup */}
          {showToolbar && (
            <div
              className="absolute z-50 flex gap-1 bg-white rounded-lg shadow-lg border border-gray-200 p-1.5"
              style={{ left: toolbarPos.x - 80, top: toolbarPos.y }}
            >
              {COLORS.map((c) => (
                <button
                  key={c.name}
                  onClick={() => addHighlight(c.value)}
                  className="w-6 h-6 rounded-full border-2 border-white hover:scale-110 transition-transform"
                  style={{ background: c.value.replace(/[\d.]+\)$/, "0.8)") }}
                  title={`Highlight ${c.name}`}
                />
              ))}
            </div>
          )}

          <Document
            file={url}
            onLoadSuccess={({ numPages: n }) => setNumPages(n)}
            loading={
              <div className="flex items-center justify-center h-64">
                <div className="animate-spin w-5 h-5 border-2 border-gray-300 border-t-gray-600 rounded-full" />
              </div>
            }
          >
            <div className="flex flex-col items-center py-6 gap-4">
              {Array.from({ length: numPages }, (_, i) => (
                <div
                  key={i}
                  className="relative shadow-sm"
                  onClick={(e) => handlePageClick(e, i + 1)}
                >
                  <Page
                    pageNumber={i + 1}
                    scale={scale}
                    renderTextLayer={true}
                    renderAnnotationLayer={false}
                  />

                  {/* Highlight overlays */}
                  {pageHighlights(i + 1).map((h) => (
                    <div key={h.id}>
                      {h.rects.map((r, ri) => (
                        <div
                          key={ri}
                          className="absolute pointer-events-none"
                          style={{
                            left: `${r.x}%`,
                            top: `${r.y}%`,
                            width: `${r.w}%`,
                            height: `${r.h}%`,
                            background: h.color,
                            mixBlendMode: "multiply",
                          }}
                        />
                      ))}
                    </div>
                  ))}

                  {/* Note pins */}
                  {pageNotes(i + 1).map((n) => (
                    <div
                      key={n.id}
                      className="absolute z-10 group"
                      style={{ left: `${n.x}%`, top: `${n.y}%` }}
                    >
                      <div
                        className="w-5 h-5 -ml-2.5 -mt-2.5 bg-blue-500 rounded-full flex items-center justify-center cursor-pointer shadow-sm hover:scale-110 transition-transform"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingNote(n.id);
                          setNoteText(n.text);
                        }}
                      >
                        <svg
                          className="w-3 h-3 text-white"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                        </svg>
                      </div>

                      {/* Note popup */}
                      {editingNote === n.id && (
                        <div
                          className="absolute left-6 top-0 w-56 bg-white rounded-lg shadow-lg border border-gray-200 p-3 z-20"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <textarea
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="Write a note..."
                            className="w-full h-20 text-xs resize-none border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-300"
                            autoFocus
                          />
                          <div className="flex justify-between mt-2">
                            <button
                              onClick={() => removeNote(n.id)}
                              className="text-[10px] text-red-400 hover:text-red-600"
                            >
                              Delete
                            </button>
                            <div className="flex gap-2">
                              <button
                                onClick={() => setEditingNote(null)}
                                className="text-[10px] text-gray-400 hover:text-gray-600"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => saveNote(n.id)}
                                className="text-[10px] text-blue-500 font-medium hover:text-blue-700"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Tooltip on hover */}
                      {n.text && editingNote !== n.id && (
                        <div className="absolute left-6 top-0 w-48 bg-gray-900 text-white text-[10px] rounded-md p-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20 leading-relaxed">
                          {n.text}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Page number */}
                  <div className="absolute bottom-2 right-3 text-[10px] text-gray-400 bg-white/80 px-1.5 py-0.5 rounded">
                    {i + 1}
                  </div>
                </div>
              ))}
            </div>
          </Document>
        </div>
      </div>

      {/* Side panel */}
      {sidePanel !== "none" && (
        <div className="w-64 border-l border-[var(--border)] bg-white flex flex-col flex-shrink-0">
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <span className="text-xs font-medium text-gray-600">
              {sidePanel === "highlights" ? "Highlights" : "Notes"}
            </span>
            <button
              onClick={() => setSidePanel("none")}
              className="p-1 rounded hover:bg-gray-100"
            >
              <svg
                className="w-3 h-3 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {sidePanel === "highlights" && (
              <div className="p-3 space-y-2">
                {highlights.length === 0 && (
                  <p className="text-[11px] text-gray-400 text-center py-8">
                    Select text to highlight
                  </p>
                )}
                {highlights.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg border border-gray-100 hover:border-gray-200 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className="w-2 h-2 rounded-full mt-1 flex-shrink-0"
                        style={{
                          background: h.color.replace(/[\d.]+\)$/, "0.8)"),
                        }}
                      />
                      <p className="flex-1 text-[11px] text-gray-600 leading-relaxed line-clamp-3">
                        {h.text}
                      </p>
                      <button
                        onClick={() => removeHighlight(h.id)}
                        className="text-gray-300 hover:text-red-400 flex-shrink-0"
                      >
                        <svg
                          className="w-3 h-3"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                    </div>
                    <p className="text-[9px] text-gray-300 mt-1 ml-4">
                      Page {h.page}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {sidePanel === "notes" && (
              <div className="p-3 space-y-2">
                {notes.length === 0 && (
                  <p className="text-[11px] text-gray-400 text-center py-8">
                    Click &quot;Note&quot; then click on a page
                  </p>
                )}
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-2.5 rounded-lg border border-gray-100 hover:border-gray-200 transition-colors cursor-pointer"
                    onClick={() => {
                      setEditingNote(n.id);
                      setNoteText(n.text);
                    }}
                  >
                    <p className="text-[11px] text-gray-600 leading-relaxed">
                      {n.text || (
                        <span className="text-gray-300 italic">Empty note</span>
                      )}
                    </p>
                    <p className="text-[9px] text-gray-300 mt-1">
                      Page {n.page}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
