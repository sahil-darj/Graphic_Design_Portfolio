import { useEffect, useRef, useState } from "react";
import { PageFlip } from "page-flip/dist/js/page-flip.module.js";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  X,
} from "lucide-react";

export interface FlipbookBrochure {
  id: number;
  title: string;
  subtitle: string;
  file: string;
  accentFrom: string;
  accentTo: string;
  cover: string;
  pageCount: number;
  aspectRatio: number;
}

interface FlipbookModalProps {
  brochure: FlipbookBrochure;
  onClose: () => void;
}

function FlipbookModal({ brochure, onClose }: FlipbookModalProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);

  const [viewMode, setViewMode] = useState<"flipbook" | "pdf">("flipbook");
  const [currentPage, setCurrentPage] = useState(0);
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("landscape");
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 800,
  }));

  const pages = Array.from(
    { length: brochure.pageCount },
    (_, i) => `/Assets/flipbook/${brochure.id}/${i + 1}.webp`
  );

  // Track viewport size so book proportions stay crisp on resize
  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Lock body scroll while open & handle Escape + Arrow keys
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (viewMode === "flipbook" && flipRef.current) {
        if (e.key === "ArrowRight") {
          flipRef.current.flipNext();
        } else if (e.key === "ArrowLeft") {
          flipRef.current.flipPrev();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, viewMode]);

  // Compute responsive single-page width & height for PageFlip
  const isNarrow = viewport.w < 768;
  const maxBookHeight = Math.max(320, Math.min(viewport.h - 210, 680));
  const maxSpreadWidth = isNarrow
    ? Math.max(240, viewport.w - 48)
    : Math.max(480, Math.min(viewport.w - 180, 1120));

  let pageHeight = maxBookHeight;
  let pageWidth = Math.round(pageHeight * brochure.aspectRatio);

  if (!isNarrow && pageWidth * 2 > maxSpreadWidth) {
    pageWidth = Math.floor(maxSpreadWidth / 2);
    pageHeight = Math.round(pageWidth / brochure.aspectRatio);
  } else if (isNarrow && pageWidth > maxSpreadWidth) {
    pageWidth = maxSpreadWidth;
    pageHeight = Math.round(pageWidth / brochure.aspectRatio);
  }

  // Mount & manage StPageFlip imperatively in an isolated child host node
  useEffect(() => {
    if (viewMode !== "flipbook" || !stageRef.current) return;

    const container = stageRef.current;
    container.innerHTML = "";

    const host = document.createElement("div");
    host.className = "mx-auto";
    container.appendChild(host);

    const pageElements = pages.map((src, idx) => {
      const pageEl = document.createElement("div");
      const isCoverOrBack = idx === 0 || idx === pages.length - 1;
      pageEl.setAttribute("data-density", isCoverOrBack ? "hard" : "soft");
      pageEl.style.cssText = `
        width: ${pageWidth}px;
        height: ${pageHeight}px;
        background: #ffffff;
        overflow: hidden;
        position: relative;
        box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.06);
      `;

      const img = document.createElement("img");
      img.src = src;
      img.alt = `${brochure.title} - Page ${idx + 1}`;
      img.draggable = false;
      img.decoding = "async";
      img.style.cssText = `
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        user-select: none;
        pointer-events: none;
      `;
      pageEl.appendChild(img);

      // Realistic inner spine shading (skip single front cover look unless opened)
      const spineShade = document.createElement("div");
      const isLeftPage = idx > 0 && idx % 2 === 1;
      spineShade.style.cssText = isLeftPage
        ? "position:absolute;inset:0;pointer-events:none;background:linear-gradient(to left, rgba(15,10,35,0.18) 0%, rgba(15,10,35,0.05) 14px, transparent 34px);"
        : "position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right, rgba(15,10,35,0.18) 0%, rgba(15,10,35,0.05) 14px, transparent 34px);";
      pageEl.appendChild(spineShade);

      return pageEl;
    });

    const pageFlip = new PageFlip(host, {
      width: pageWidth,
      height: pageHeight,
      size: "fixed",
      minWidth: 240,
      maxWidth: 900,
      minHeight: 320,
      maxHeight: 900,
      drawShadow: true,
      flippingTime: 750,
      usePortrait: true,
      startZIndex: 10,
      autoSize: true,
      maxShadowOpacity: 0.55,
      showCover: true,
      mobileScrollSupport: false,
      clickEventForward: true,
      useMouseEvents: true,
      swipeDistance: 25,
      showPageCorners: true,
      disableFlipByClick: false,
      startPage: Math.min(currentPage, pages.length - 1),
    });

    pageFlip.on("init", (e) => {
      const payload = e.data as unknown as { page: number; mode: "portrait" | "landscape" };
      if (payload && typeof payload.page === "number") {
        setCurrentPage(payload.page);
      }
      if (payload && payload.mode) {
        setOrientation(payload.mode);
      }
    });

    pageFlip.on("flip", (e) => {
      if (typeof e.data === "number") {
        setCurrentPage(e.data);
      }
    });

    pageFlip.on("changeOrientation", (e) => {
      if (e.data === "portrait" || e.data === "landscape") {
        setOrientation(e.data);
      }
    });

    pageFlip.loadFromHTML(pageElements);
    flipRef.current = pageFlip;

    return () => {
      flipRef.current = null;
      try {
        pageFlip.destroy();
      } catch {
        // ignore if already removed
      }
      container.innerHTML = "";
    };
    // Re-init cleanly when brochure, viewMode, or dimensions change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brochure.id, viewMode, pageWidth, pageHeight]);

  // Format readable page indicator (Cover / Pages 2–3 / Back Cover)
  const getPageStatus = () => {
    if (orientation === "portrait") {
      return `Page ${currentPage + 1} of ${brochure.pageCount}`;
    }
    if (currentPage === 0) {
      return `Cover · 1 of ${brochure.pageCount}`;
    }
    if (currentPage === brochure.pageCount - 1 && brochure.pageCount % 2 === 0) {
      return `Back Cover · ${brochure.pageCount} of ${brochure.pageCount}`;
    }
    const rightPage = Math.min(currentPage + 2, brochure.pageCount);
    if (currentPage + 1 === rightPage) {
      return `Page ${currentPage + 1} of ${brochure.pageCount}`;
    }
    return `Pages ${currentPage + 1}–${rightPage} of ${brochure.pageCount}`;
  };

  const isFirst = currentPage === 0;
  const isLast =
    orientation === "portrait"
      ? currentPage >= brochure.pageCount - 1
      : currentPage >= brochure.pageCount - 2 &&
        (currentPage === brochure.pageCount - 1 || brochure.pageCount % 2 === 1);

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col select-none"
      style={{
        background:
          "radial-gradient(circle at 50% 45%, rgba(30,18,58,0.97) 0%, rgba(10,6,22,0.98) 100%)",
        backdropFilter: "blur(12px)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* ── Top Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-white/[0.05] border-b border-white/10 flex-shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shadow-lg"
            style={{
              background: `linear-gradient(135deg,${brochure.accentFrom},${brochure.accentTo})`,
            }}
          >
            <BookOpen size={18} className="text-white" />
          </div>
          <div>
            <h3 className="text-white font-bold text-sm leading-tight">
              {brochure.title}
            </h3>
            <p className="text-white/55 text-xs">{brochure.subtitle}</p>
          </div>
        </div>

        {/* Center badge / mode switcher */}
        <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-full p-1">
          <button
            onClick={() => setViewMode("flipbook")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              viewMode === "flipbook"
                ? "bg-white text-gray-900 shadow"
                : "text-white/70 hover:text-white"
            }`}
          >
            <BookOpen size={13} />
            Flipbook
          </button>
          <button
            onClick={() => setViewMode("pdf")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              viewMode === "pdf"
                ? "bg-white text-gray-900 shadow"
                : "text-white/70 hover:text-white"
            }`}
          >
            <FileText size={13} />
            PDF View
          </button>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          <a
            href={brochure.file}
            download
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full text-white text-xs font-bold hover:opacity-90 transition-opacity shadow"
            style={{
              background: `linear-gradient(135deg,${brochure.accentFrom},${brochure.accentTo})`,
            }}
          >
            <Download size={13} /> Download
          </a>
          <button
            onClick={onClose}
            aria-label="Close reader"
            className="w-9 h-9 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 transition-all"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* ── Reader Body ── */}
      {viewMode === "flipbook" ? (
        <div
          className="flex-1 flex flex-col items-center justify-center px-3 sm:px-8 py-4 overflow-hidden relative"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {/* Ambient glow behind the open book */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[520px] h-[360px] rounded-full opacity-25 blur-[90px]"
            style={{
              background: `radial-gradient(circle, ${brochure.accentFrom}, ${brochure.accentTo}, transparent)`,
            }}
          />

          {/* Book Stage + Side Navigation Arrows */}
          <div className="relative flex items-center justify-center gap-3 sm:gap-6 z-10">
            <button
              onClick={() => flipRef.current?.flipPrev()}
              disabled={isFirst}
              aria-label="Previous page"
              className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 border border-white/15 backdrop-blur-md items-center justify-center text-white hover:bg-white/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-25 disabled:pointer-events-none shadow-lg"
            >
              <ChevronLeft size={22} />
            </button>

            <div
              className="rounded-lg shadow-[0_28px_70px_rgba(0,0,0,0.75)]"
              style={{
                filter: "drop-shadow(0 18px 40px rgba(0,0,0,0.65))",
              }}
            >
              <div ref={stageRef} />
            </div>

            <button
              onClick={() => flipRef.current?.flipNext()}
              disabled={isLast}
              aria-label="Next page"
              className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 border border-white/15 backdrop-blur-md items-center justify-center text-white hover:bg-white/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-25 disabled:pointer-events-none shadow-lg"
            >
              <ChevronRight size={22} />
            </button>
          </div>

          {/* Bottom Controls & Page Indicator */}
          <div className="mt-5 flex flex-col items-center gap-2.5 z-10">
            <div className="flex items-center gap-3 bg-white/[0.08] border border-white/15 rounded-full px-4 py-1.5 backdrop-blur-md">
              <button
                onClick={() => flipRef.current?.flipPrev()}
                disabled={isFirst}
                aria-label="Previous page"
                className="text-white/80 hover:text-white disabled:opacity-30 transition-opacity p-1"
              >
                <ChevronLeft size={16} />
              </button>

              <span className="text-white text-xs font-semibold tracking-wide min-w-[120px] text-center">
                {getPageStatus()}
              </span>

              <button
                onClick={() => flipRef.current?.flipNext()}
                disabled={isLast}
                aria-label="Next page"
                className="text-white/80 hover:text-white disabled:opacity-30 transition-opacity p-1"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Quick Page Dots (or clean scrubber for large magazines) */}
            {pages.length <= 18 ? (
              <div className="flex items-center gap-1.5 flex-wrap justify-center max-w-md">
                {pages.map((_, idx) => {
                  const isActive =
                    orientation === "portrait"
                      ? idx === currentPage
                      : idx === currentPage ||
                        (currentPage > 0 && idx === currentPage + 1);
                  return (
                    <button
                      key={idx}
                      onClick={() => flipRef.current?.flip(idx)}
                      aria-label={`Go to page ${idx + 1}`}
                      title={`Page ${idx + 1}`}
                      className={`h-2 rounded-full transition-all duration-200 ${
                        isActive ? "w-6" : "w-2 bg-white/25 hover:bg-white/50"
                      }`}
                      style={
                        isActive
                          ? {
                              background: `linear-gradient(90deg,${brochure.accentFrom},${brochure.accentTo})`,
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-3 w-64 sm:w-80">
                <span className="text-[11px] text-white/50 font-medium">1</span>
                <input
                  type="range"
                  min={0}
                  max={pages.length - 1}
                  value={currentPage}
                  onChange={(e) => {
                    const target = Number(e.target.value);
                    if (Math.abs(target - currentPage) <= 4) {
                      flipRef.current?.flip(target);
                    } else {
                      flipRef.current?.turnToPage(target);
                    }
                  }}
                  aria-label="Jump to page"
                  className="w-full accent-purple-500 cursor-pointer"
                />
                <span className="text-[11px] text-white/50 font-medium">{pages.length}</span>
              </div>
            )}

            <p className="text-white/40 text-[11px] hidden sm:block">
              Drag any corner, click a page, or use ← → arrow keys to flip
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-hidden">
          <iframe
            src={`${brochure.file}#toolbar=1&navpanes=1&scrollbar=1&view=FitH`}
            className="w-full h-full border-0"
            title={brochure.title}
          />
        </div>
      )}
    </div>
  );
}

export default FlipbookModal;
