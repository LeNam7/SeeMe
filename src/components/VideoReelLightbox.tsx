'use client';

import React, { useEffect, useRef } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Film,
  Clock,
} from 'lucide-react';
import type { LibraryVideoItem } from '@/data/libraryMedia';

interface VideoReelLightboxProps {
  videos: LibraryVideoItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}

export function VideoReelLightbox({
  videos,
  activeIndex,
  onClose,
  onChangeIndex,
}: VideoReelLightboxProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < videos.length;
  const current = isOpen ? videos[activeIndex] : null;

  // Lock body scroll while lightbox is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % videos.length);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + videos.length) % videos.length);
      } else if (e.key === ' ') {
        const vid = videoRef.current;
        if (vid && document.activeElement?.tagName !== 'BUTTON') {
          e.preventDefault();
          if (vid.paused) {
            vid.play().catch(() => {});
          } else {
            vid.pause();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeIndex, videos.length, onClose, onChangeIndex]);

  // Auto-play newly selected video
  useEffect(() => {
    if (!isOpen || !current) return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    const p = vid.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        vid.muted = true;
        vid.play().catch(() => {});
      });
    }
  }, [isOpen, current?.id]);

  if (!isOpen || !current || activeIndex === null) return null;

  const isHorizontal = current.orientation === 'horizontal';

  function handlePrev() {
    if (activeIndex === null) return;
    onChangeIndex((activeIndex - 1 + videos.length) % videos.length);
  }

  function handleNext() {
    if (activeIndex === null) return;
    onChangeIndex((activeIndex + 1) % videos.length);
  }

  function handleTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#110f0d]/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Đang phát video: ${current.title}`}
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      data-video-lightbox
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between gap-3 text-[#f6f1e7] max-w-6xl w-full mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#8d3f28]/85 text-[#f6f1e7] font-semibold">
            <Film className="w-3.5 h-3.5" />
            {current.category}
          </span>
          <span className="text-[#c2bab0] font-semibold tabular-nums">
            {activeIndex + 1} / {videos.length}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[#a8a096] tabular-nums">
            <Clock className="w-3.5 h-3.5" />
            {current.durationLabel}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[#a8a096]">
            {current.hasAudio ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-[#d9a68b]" />
                Có âm thanh
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                Không tiếng
              </>
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#f6f1e7] transition cursor-pointer"
          aria-label="Đóng trình phát video"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Video Stage */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center relative my-3 max-w-6xl w-full mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {videos.length > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-0 sm:left-2 z-20 p-2.5 sm:p-3 rounded-full bg-[#1c1916]/85 hover:bg-[#8d3f28] border border-white/15 text-[#f6f1e7] transition shadow-xl cursor-pointer"
            aria-label="Video trước"
          >
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}

        <div
          className={`relative rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl flex items-center justify-center ${
            isHorizontal
              ? 'w-full max-w-4xl aspect-video max-h-[72vh]'
              : 'h-full max-h-[74vh] aspect-[9/16] max-w-[88vw]'
          }`}
        >
          <video
            key={current.id}
            ref={videoRef}
            src={current.src}
            poster={current.poster}
            controls
            playsInline
            preload="auto"
            className="w-full h-full object-contain bg-black"
          >
            Trình duyệt của bạn chưa hỗ trợ phát video trực tiếp.
          </video>
        </div>

        {videos.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-0 sm:right-2 z-20 p-2.5 sm:p-3 rounded-full bg-[#1c1916]/85 hover:bg-[#8d3f28] border border-white/15 text-[#f6f1e7] transition shadow-xl cursor-pointer"
            aria-label="Video tiếp theo"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}
      </div>

      {/* Caption & Navigation Hint */}
      <div
        className="text-center max-w-2xl mx-auto space-y-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-base sm:text-lg font-bold text-[#f6f1e7] leading-snug">
          {current.title}
        </h3>
        <p className="text-xs text-[#a8a096]">
          Vuốt ngang trên điện thoại hoặc dùng phím mũi tên ← / → để chuyển nhanh giữa các video
        </p>
      </div>
    </div>
  );
}
