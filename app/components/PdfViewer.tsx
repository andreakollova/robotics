"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

// Lazy page component - only renders when visible
function LazyPage({
  pageNum,
  scale,
  renderTextLayer,
  children,
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onMouseLeave,
  onClick,
  className,
}: {
  pageNum: number;
  scale: number;
  renderTextLayer: boolean;
  children: React.ReactNode;
  onMouseDown?: (e: React.MouseEvent) => void;
  onMouseMove?: (e: React.MouseEvent) => void;
  onMouseUp?: () => void;
  onMouseLeave?: () => void;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          setHasLoaded(true);
        } else {
          setIsVisible(false);
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      onClick={onClick}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseLeave}
    >
      {(isVisible || hasLoaded) ? (
        <>
          <Page
            pageNumber={pageNum}
            scale={scale}
            renderTextLayer={renderTextLayer}
            renderAnnotationLayer={false}
          />
          {children}
        </>
      ) : (
        <div
          style={{
            width: 595 * scale,
            height: 842 * scale,
            background: "white",
          }}
          className="flex items-center justify-center text-gray-300 text-xs"
        >
          Page {pageNum}
        </div>
      )}
    </div>
  );
}

interface Highlight {
  id: string;
  page: number;
  text: string;
  color: string;
  rects: { x: number; y: number; w: number; h: number }[];
}

interface Note {
  id: string;
  page: number;
  x: number;
  y: number;
  text: string;
  createdAt: string;
}

interface TextAnnotation {
  id: string;
  page: number;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
}

interface DrawingStroke {
  id: string;
  page: number;
  points: { x: number; y: number }[];
  color: string;
  width: number;
}

type Tool = "select" | "note" | "text" | "draw";

const COLORS = [
  { name: "Yellow", value: "rgba(255, 235, 59, 0.35)" },
  { name: "Green", value: "rgba(76, 175, 80, 0.3)" },
  { name: "Pink", value: "rgba(233, 30, 99, 0.25)" },
  { name: "Blue", value: "rgba(33, 150, 243, 0.25)" },
];

const PEN_COLORS = ["#1a1a1a", "#2563eb", "#dc2626", "#16a34a", "#9333ea"];

function getStorageKey(filename: string, type: string) {
  return `iu-docs:${filename}:${type}`;
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent;
    setIsMobile(/iPad|iPhone|iPod|Android/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua)));
  }, []);
  return isMobile;
}

export default function PdfViewer({
  url,
  filename,
}: {
  url: string;
  filename: string;
}) {
  const isMobile = useIsMobile();
  const [numPages, setNumPages] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [scale, setScale] = useState(1.2);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [textAnnotations, setTextAnnotations] = useState<TextAnnotation[]>([]);
  const [drawings, setDrawings] = useState<DrawingStroke[]>([]);
  const [showToolbar, setShowToolbar] = useState(false);
  const [toolbarPos, setToolbarPos] = useState({ x: 0, y: 0 });
  const [selectedText, setSelectedText] = useState("");
  const [selectionRects, setSelectionRects] = useState<{
    page: number;
    rects: { x: number; y: number; w: number; h: number }[];
  }>({ page: 0, rects: [] });
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [activeTool, setActiveTool] = useState<Tool>("select");
  const [editingText, setEditingText] = useState<string | null>(null);
  const [editingTextValue, setEditingTextValue] = useState("");
  const [penColor, setPenColor] = useState("#1a1a1a");
  const [penWidth, setPenWidth] = useState(2);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentStroke, setCurrentStroke] = useState<{
    page: number;
    points: { x: number; y: number }[];
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [sidePanel, setSidePanel] = useState<
    "none" | "highlights" | "notes"
  >("none");

  // Load saved data
  useEffect(() => {
    const h = localStorage.getItem(getStorageKey(filename, "highlights"));
    const n = localStorage.getItem(getStorageKey(filename, "notes"));
    const t = localStorage.getItem(getStorageKey(filename, "texts"));
    const d = localStorage.getItem(getStorageKey(filename, "drawings"));
    setHighlights(h ? JSON.parse(h) : []);
    setNotes(n ? JSON.parse(n) : []);
    setTextAnnotations(t ? JSON.parse(t) : []);
    setDrawings(d ? JSON.parse(d) : []);
    setSidePanel("none");
    setShowToolbar(false);
    setActiveTool("select");
  }, [filename]);

  // Save all data
  useEffect(() => {
    localStorage.setItem(getStorageKey(filename, "highlights"), JSON.stringify(highlights));
  }, [highlights, filename]);
  useEffect(() => {
    localStorage.setItem(getStorageKey(filename, "notes"), JSON.stringify(notes));
  }, [notes, filename]);
  useEffect(() => {
    localStorage.setItem(getStorageKey(filename, "texts"), JSON.stringify(textAnnotations));
  }, [textAnnotations, filename]);
  useEffect(() => {
    localStorage.setItem(getStorageKey(filename, "drawings"), JSON.stringify(drawings));
  }, [drawings, filename]);

  // Text selection for highlights
  const handleTextSelection = useCallback(() => {
    if (activeTool !== "select") return;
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

    const pageEl = range.startContainer.parentElement?.closest(".react-pdf__Page");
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

    const containerRect = containerRef.current?.getBoundingClientRect();
    if (containerRect) {
      const lastRect = rects[rects.length - 1];
      setToolbarPos({
        x: lastRect.right - containerRect.left,
        y: lastRect.bottom - containerRect.top + 8,
      });
    }

    setShowToolbar(true);
  }, [activeTool]);

  useEffect(() => {
    document.addEventListener("mouseup", handleTextSelection);
    return () => document.removeEventListener("mouseup", handleTextSelection);
  }, [handleTextSelection]);

  const addHighlight = (color: string) => {
    if (!selectedText || selectionRects.rects.length === 0) return;
    setHighlights((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        page: selectionRects.page,
        text: selectedText,
        color,
        rects: selectionRects.rects,
      },
    ]);
    setShowToolbar(false);
    window.getSelection()?.removeAllRanges();
  };

  const handlePageClick = (e: React.MouseEvent, pageNum: number) => {
    const pageEl = (e.target as HTMLElement).closest(".react-pdf__Page");
    if (!pageEl) return;

    const rect = pageEl.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    if (activeTool === "note") {
      const newNote: Note = {
        id: Date.now().toString(),
        page: pageNum,
        x,
        y,
        text: "",
        createdAt: new Date().toISOString(),
      };
      setNotes((prev) => [...prev, newNote]);
      setEditingNote(newNote.id);
      setNoteText("");
    } else if (activeTool === "text") {
      const newText: TextAnnotation = {
        id: Date.now().toString(),
        page: pageNum,
        x,
        y,
        text: "",
        color: penColor,
        fontSize: 14,
      };
      setTextAnnotations((prev) => [...prev, newText]);
      setEditingText(newText.id);
      setEditingTextValue("");
    }
  };

  // Drawing handlers
  const handleDrawStart = (e: React.MouseEvent, pageNum: number) => {
    if (activeTool !== "draw") return;
    e.preventDefault();

    const pageEl = (e.target as HTMLElement).closest(".react-pdf__Page");
    if (!pageEl) return;

    const rect = pageEl.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    setIsDrawing(true);
    setCurrentStroke({ page: pageNum, points: [{ x, y }] });
  };

  const handleDrawMove = (e: React.MouseEvent, pageNum: number) => {
    if (!isDrawing || !currentStroke || currentStroke.page !== pageNum) return;

    const pageEl = (e.target as HTMLElement).closest(".react-pdf__Page");
    if (!pageEl) return;

    const rect = pageEl.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    setCurrentStroke((prev) =>
      prev ? { ...prev, points: [...prev.points, { x, y }] } : null
    );
  };

  const handleDrawEnd = () => {
    if (!isDrawing || !currentStroke || currentStroke.points.length < 2) {
      setIsDrawing(false);
      setCurrentStroke(null);
      return;
    }

    setDrawings((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        page: currentStroke.page,
        points: currentStroke.points,
        color: penColor,
        width: penWidth,
      },
    ]);
    setIsDrawing(false);
    setCurrentStroke(null);
  };

  const saveNote = (id: string) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, text: noteText } : n)));
    setEditingNote(null);
  };

  const saveTextAnnotation = (id: string) => {
    if (!editingTextValue.trim()) {
      setTextAnnotations((prev) => prev.filter((t) => t.id !== id));
    } else {
      setTextAnnotations((prev) =>
        prev.map((t) => (t.id === id ? { ...t, text: editingTextValue } : t))
      );
    }
    setEditingText(null);
  };

  const pointsToPath = (points: { x: number; y: number }[]) => {
    if (points.length < 2) return "";
    return points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
      .join(" ");
  };

  const pageHighlights = (p: number) => highlights.filter((h) => h.page === p);
  const pageNotes = (p: number) => notes.filter((n) => n.page === p);
  const pageTexts = (p: number) => textAnnotations.filter((t) => t.page === p);
  const pageDrawings = (p: number) => drawings.filter((d) => d.page === p);

  const cursorClass =
    activeTool === "note" || activeTool === "text"
      ? "cursor-crosshair"
      : activeTool === "draw"
      ? "cursor-crosshair"
      : "";

  // Mobile/iPad: use native PDF viewer
  if (isMobile) {
    return (
      <div className="h-full flex flex-col">
        <div className="h-10 flex items-center justify-center px-4 border-b border-[var(--border)] bg-white flex-shrink-0">
          <span className="text-xs text-gray-500">{filename.replace(/\.pdf$/i, "").replace(/_/g, " ")}</span>
        </div>
        <iframe
          src={url}
          className="flex-1 w-full border-none"
          title={filename}
        />
      </div>
    );
  }

  return (
    <div className="h-full flex">
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="h-10 flex items-center justify-between px-4 border-b border-[var(--border)] bg-white flex-shrink-0">
          <div className="flex items-center gap-1">
            {/* Zoom */}
            <button
              onClick={() => setScale((s) => Math.max(0.5, s - 0.2))}
              className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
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
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>

            <div className="w-px h-4 bg-gray-200 mx-2" />

            {/* Tools */}
            <button
              onClick={() => setActiveTool("select")}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                activeTool === "select" ? "bg-gray-100 text-gray-800" : "hover:bg-gray-100 text-gray-500"
              }`}
              title="Select & Highlight"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zM12 2.25V4.5m5.834.166l-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243l-1.59-1.59" />
              </svg>
            </button>

            <button
              onClick={() => setActiveTool("text")}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                activeTool === "text" ? "bg-blue-50 text-blue-600" : "hover:bg-gray-100 text-gray-500"
              }`}
              title="Add text"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
              </svg>
              <span className="text-[11px]">Text</span>
            </button>

            <button
              onClick={() => setActiveTool("draw")}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                activeTool === "draw" ? "bg-blue-50 text-blue-600" : "hover:bg-gray-100 text-gray-500"
              }`}
              title="Draw"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42" />
              </svg>
              <span className="text-[11px]">Draw</span>
            </button>

            <button
              onClick={() => setActiveTool("note")}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                activeTool === "note" ? "bg-blue-50 text-blue-600" : "hover:bg-gray-100 text-gray-500"
              }`}
              title="Add note pin"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
              </svg>
              <span className="text-[11px]">Note</span>
            </button>

            {/* Pen options (shown when draw or text is active) */}
            {(activeTool === "draw" || activeTool === "text") && (
              <>
                <div className="w-px h-4 bg-gray-200 mx-2" />
                {PEN_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setPenColor(c)}
                    className={`w-5 h-5 rounded-full border-2 ${
                      penColor === c ? "border-gray-400 scale-110" : "border-transparent"
                    } hover:scale-110 transition-transform`}
                    style={{ background: c }}
                  />
                ))}
                {activeTool === "draw" && (
                  <>
                    <div className="w-px h-4 bg-gray-200 mx-2" />
                    {[1, 2, 4].map((w) => (
                      <button
                        key={w}
                        onClick={() => setPenWidth(w)}
                        className={`px-1.5 py-0.5 rounded text-[10px] ${
                          penWidth === w
                            ? "bg-gray-200 text-gray-700"
                            : "text-gray-400 hover:bg-gray-100"
                        }`}
                      >
                        {w === 1 ? "S" : w === 2 ? "M" : "L"}
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            {/* Undo last drawing */}
            {drawings.length > 0 && activeTool === "draw" && (
              <button
                onClick={() => setDrawings((prev) => prev.slice(0, -1))}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-400 text-[10px]"
                title="Undo last stroke"
              >
                Undo
              </button>
            )}

            <button
              onClick={() => setSidePanel(sidePanel === "highlights" ? "none" : "highlights")}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                sidePanel === "highlights" ? "bg-yellow-50 text-yellow-700" : "hover:bg-gray-100 text-gray-500"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                <path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z" />
              </svg>
              {highlights.length > 0 && <span className="text-[11px]">{highlights.length}</span>}
            </button>

            <button
              onClick={() => setSidePanel(sidePanel === "notes" ? "none" : "notes")}
              className={`p-1.5 rounded text-xs flex items-center gap-1 ${
                sidePanel === "notes" ? "bg-blue-50 text-blue-600" : "hover:bg-gray-100 text-gray-500"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
              </svg>
              {(notes.length + textAnnotations.length) > 0 && (
                <span className="text-[11px]">{notes.length + textAnnotations.length}</span>
              )}
            </button>
          </div>
        </div>

        {/* PDF */}
        <div
          ref={containerRef}
          className={`flex-1 overflow-auto bg-gray-100 relative ${cursorClass}`}
        >
          {/* Highlight color picker popup */}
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
                  title={c.name}
                />
              ))}
            </div>
          )}

          {loadError ? (
            <div className="flex flex-col items-center justify-center h-full gap-4">
              <p className="text-sm text-gray-500">Could not render PDF inline</p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600"
              >
                Open PDF in new tab
              </a>
            </div>
          ) : (
          <Document
            file={url}
            onLoadSuccess={({ numPages: n }) => { setNumPages(n); setLoadError(false); }}
            onLoadError={() => setLoadError(true)}
            loading={
              <div className="flex items-center justify-center h-64">
                <div className="animate-spin w-5 h-5 border-2 border-gray-300 border-t-gray-600 rounded-full" />
              </div>
            }
          >
            <div className="flex flex-col items-center py-6 gap-4">
              {Array.from({ length: numPages }, (_, i) => {
                const pageNum = i + 1;
                return (
                  <LazyPage
                    key={i}
                    pageNum={pageNum}
                    scale={scale}
                    renderTextLayer={activeTool === "select"}
                    className="relative shadow-sm"
                    onClick={(e) => handlePageClick(e, pageNum)}
                    onMouseDown={(e) => handleDrawStart(e, pageNum)}
                    onMouseMove={(e) => handleDrawMove(e, pageNum)}
                    onMouseUp={handleDrawEnd}
                    onMouseLeave={handleDrawEnd}
                  >

                    {/* Drawing SVG overlay */}
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      {pageDrawings(pageNum).map((d) => (
                        <path
                          key={d.id}
                          d={pointsToPath(d.points)}
                          stroke={d.color}
                          strokeWidth={d.width * 0.15}
                          fill="none"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                      {currentStroke && currentStroke.page === pageNum && (
                        <path
                          d={pointsToPath(currentStroke.points)}
                          stroke={penColor}
                          strokeWidth={penWidth * 0.15}
                          fill="none"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                    </svg>

                    {/* Highlight overlays */}
                    {pageHighlights(pageNum).map((h) => (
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

                    {/* Text annotations */}
                    {pageTexts(pageNum).map((t) => (
                      <div
                        key={t.id}
                        className="absolute z-10"
                        style={{ left: `${t.x}%`, top: `${t.y}%` }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {editingText === t.id ? (
                          <textarea
                            value={editingTextValue}
                            onChange={(e) => setEditingTextValue(e.target.value)}
                            onBlur={() => saveTextAnnotation(t.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") saveTextAnnotation(t.id);
                            }}
                            className="bg-white/90 border border-blue-300 rounded px-1.5 py-0.5 text-xs min-w-[120px] min-h-[28px] resize focus:outline-none"
                            style={{ color: t.color, fontSize: t.fontSize * scale * 0.6 }}
                            autoFocus
                          />
                        ) : (
                          <div
                            className="cursor-pointer hover:bg-blue-50/50 rounded px-0.5 whitespace-pre-wrap"
                            style={{
                              color: t.color,
                              fontSize: t.fontSize * scale * 0.6,
                              lineHeight: 1.4,
                            }}
                            onDoubleClick={() => {
                              setEditingText(t.id);
                              setEditingTextValue(t.text);
                            }}
                          >
                            {t.text}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setTextAnnotations((prev) =>
                                  prev.filter((a) => a.id !== t.id)
                                );
                              }}
                              className="ml-1 text-gray-300 hover:text-red-400 inline-block align-top"
                              style={{ fontSize: 10 }}
                            >
                              x
                            </button>
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Note pins */}
                    {pageNotes(pageNum).map((n) => (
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
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                          </svg>
                        </div>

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
                                onClick={() => {
                                  setNotes((prev) => prev.filter((x) => x.id !== n.id));
                                  setEditingNote(null);
                                }}
                                className="text-[10px] text-red-400 hover:text-red-600"
                              >
                                Delete
                              </button>
                              <div className="flex gap-2">
                                <button
                                  onClick={() => setEditingNote(null)}
                                  className="text-[10px] text-gray-400"
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={() => saveNote(n.id)}
                                  className="text-[10px] text-blue-500 font-medium"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {n.text && editingNote !== n.id && (
                          <div className="absolute left-6 top-0 w-48 bg-gray-900 text-white text-[10px] rounded-md p-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20 leading-relaxed">
                            {n.text}
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Page number */}
                    <div className="absolute bottom-2 right-3 text-[10px] text-gray-400 bg-white/80 px-1.5 py-0.5 rounded">
                      {pageNum}
                    </div>
                  </LazyPage>
                );
              })}
            </div>
          </Document>
          )}
        </div>
      </div>

      {/* Side panel */}
      {sidePanel !== "none" && (
        <div className="w-64 border-l border-[var(--border)] bg-white flex flex-col flex-shrink-0">
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <span className="text-xs font-medium text-gray-600">
              {sidePanel === "highlights" ? "Highlights" : "Notes & Text"}
            </span>
            <button
              onClick={() => setSidePanel("none")}
              className="p-1 rounded hover:bg-gray-100"
            >
              <svg className="w-3 h-3 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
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
                  <div key={h.id} className="p-2.5 rounded-lg border border-gray-100 hover:border-gray-200">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className="w-2 h-2 rounded-full mt-1 flex-shrink-0"
                        style={{ background: h.color.replace(/[\d.]+\)$/, "0.8)") }}
                      />
                      <p className="flex-1 text-[11px] text-gray-600 leading-relaxed line-clamp-3">
                        {h.text}
                      </p>
                      <button
                        onClick={() => setHighlights((prev) => prev.filter((x) => x.id !== h.id))}
                        className="text-gray-300 hover:text-red-400 flex-shrink-0"
                      >
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <p className="text-[9px] text-gray-300 mt-1 ml-4">Page {h.page}</p>
                  </div>
                ))}
              </div>
            )}

            {sidePanel === "notes" && (
              <div className="p-3 space-y-2">
                {notes.length === 0 && textAnnotations.length === 0 && (
                  <p className="text-[11px] text-gray-400 text-center py-8">
                    Use Note or Text tool
                  </p>
                )}
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-2.5 rounded-lg border border-gray-100 hover:border-gray-200 cursor-pointer"
                    onClick={() => { setEditingNote(n.id); setNoteText(n.text); }}
                  >
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0" />
                      <p className="text-[11px] text-gray-600 leading-relaxed">
                        {n.text || <span className="text-gray-300 italic">Empty note</span>}
                      </p>
                    </div>
                    <p className="text-[9px] text-gray-300 mt-1 ml-3.5">Page {n.page}</p>
                  </div>
                ))}
                {textAnnotations.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-lg border border-gray-100 hover:border-gray-200 cursor-pointer"
                    onClick={() => { setEditingText(t.id); setEditingTextValue(t.text); }}
                  >
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: t.color }} />
                      <p className="text-[11px] text-gray-600 leading-relaxed">{t.text}</p>
                    </div>
                    <p className="text-[9px] text-gray-300 mt-1 ml-3.5">Page {t.page} - text</p>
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
