'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Play,
  Film,
  Image as ImageIcon,
  VolumeX,
  X,
  ChevronLeft,
  ChevronRight,
  Expand,
  ArrowLeft,
} from 'lucide-react';
import {
  LIBRARY_VIDEOS,
  LIBRARY_PHOTOS,
  VIDEO_CATEGORIES,
  PHOTO_CATEGORIES,
  type LibraryVideoCategory,
  type LibraryPhotoCategory,
} from '@/data/libraryMedia';
import { VideoReelLightbox } from './VideoReelLightbox';

const PHOTOS_PAGE_SIZE = 24;

export function MediaLibraryClient() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'anh' ? 'photos' : 'videos';

  const [activeTab, setActiveTab] = useState<'videos' | 'photos'>(initialTab);
  const [videoCat, setVideoCat] = useState<'Tất cả' | LibraryVideoCategory>('Tất cả');
  const [photoCat, setPhotoCat] = useState<'Tất cả' | LibraryPhotoCategory>('Tất cả');
  const [visiblePhotoCount, setVisiblePhotoCount] = useState(PHOTOS_PAGE_SIZE);

  const [activeVideoIndex, setActiveVideoIndex] = useState<number | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'anh') setActiveTab('photos');
    else if (t === 'video') setActiveTab('videos');
  }, [searchParams]);

  const filteredVideos = useMemo(() => {
    if (videoCat === 'Tất cả') return LIBRARY_VIDEOS;
    return LIBRARY_VIDEOS.filter((v) => v.category === videoCat);
  }, [videoCat]);

  const filteredPhotos = useMemo(() => {
    if (photoCat === 'Tất cả') return LIBRARY_PHOTOS;
    return LIBRARY_PHOTOS.filter((p) => p.category === photoCat);
  }, [photoCat]);

  const displayedPhotos = useMemo(
    () => filteredPhotos.slice(0, visiblePhotoCount),
    [filteredPhotos, visiblePhotoCount]
  );

  // Photo lightbox keyboard support & scroll lock
  useEffect(() => {
    if (activePhotoIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePhotoIndex(null);
      if (e.key === 'ArrowRight') {
        setActivePhotoIndex((i) => (i === null ? null : (i + 1) % filteredPhotos.length));
      }
      if (e.key === 'ArrowLeft') {
        setActivePhotoIndex((i) =>
          i === null ? null : (i - 1 + filteredPhotos.length) % filteredPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activePhotoIndex, filteredPhotos.length]);

  const currentPhoto =
    activePhotoIndex !== null && activePhotoIndex < filteredPhotos.length
      ? filteredPhotos[activePhotoIndex]
      : null;

  return (
    <div className="min-h-screen bg-[#f6f1e7] text-[#221f1c]">
      {/* Editorial Header Banner */}
      <section className="bg-[#1c1916] text-[#f6f1e7] pt-24 pb-10 lg:pt-28 lg:pb-14 border-b border-white/10">
        <div className="wrap space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d9a68b] hover:text-[#f6f1e7] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại trang chủ SEEME
          </Link>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <span className="inline-block text-xs uppercase tracking-[0.18em] text-[#d9a68b] font-bold">
                Thư viện thực tế · Thôn Lô Lô Chải, Lũng Cú
              </span>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[40px] font-extrabold text-[#f6f1e7] leading-tight tracking-tight m-0">
                Trọn bộ video &amp; khung hình chân thực tại SEEME Homestay
              </h1>
              <p className="text-sm sm:text-base text-[#cdc5b9] leading-relaxed m-0">
                Toàn bộ thước phim và hình ảnh được ghi lại thực tế tại SEEME và bản Lô Lô Chải qua
                từng mùa hoa đào, mùa hồng chín, mùa sương sớm — bấm vào bất kỳ video hay ảnh nào
                để xem toàn màn hình và lướt liên tục.
              </p>
            </div>

            <div className="flex shrink-0">
              <div className="flex items-center divide-x divide-white/10 px-2 py-3 rounded-2xl bg-[#24201c] border border-white/10 w-full sm:w-auto">
                <div className="px-5 py-1">
                  <strong className="block font-display text-2xl sm:text-3xl font-extrabold text-[#d9a68b] tabular-nums leading-none">
                    {LIBRARY_VIDEOS.length}
                  </strong>
                  <span className="block text-xs text-[#b8afa2] mt-1.5 whitespace-nowrap">
                    Video thực tế
                  </span>
                </div>
                <div className="px-5 py-1">
                  <strong className="block font-display text-2xl sm:text-3xl font-extrabold text-[#d9a68b] tabular-nums leading-none">
                    {LIBRARY_PHOTOS.length}
                  </strong>
                  <span className="block text-xs text-[#b8afa2] mt-1.5 whitespace-nowrap">
                    Khung hình chọn lọc
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Mode Switcher: Videos vs Photos */}
          <div
            className="flex flex-wrap gap-2.5 pt-2"
            role="tablist"
            aria-label="Chọn loại nội dung thư viện"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'videos'}
              onClick={() => {
                setActiveTab('videos');
                setActivePhotoIndex(null);
              }}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer border ${
                activeTab === 'videos'
                  ? 'bg-[#8d3f28] text-[#f6f1e7] border-[#c47858]'
                  : 'bg-[#26221e] text-[#d6cfc5] border-white/10 hover:bg-[#302a25]'
              }`}
              data-library-tab="videos"
            >
              <Film className="w-4 h-4" />
              Video thực tế ({LIBRARY_VIDEOS.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'photos'}
              onClick={() => {
                setActiveTab('photos');
                setActiveVideoIndex(null);
              }}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer border ${
                activeTab === 'photos'
                  ? 'bg-[#8d3f28] text-[#f6f1e7] border-[#c47858]'
                  : 'bg-[#26221e] text-[#d6cfc5] border-white/10 hover:bg-[#302a25]'
              }`}
              data-library-tab="photos"
            >
              <ImageIcon className="w-4 h-4" />
              Thư viện ảnh ({LIBRARY_PHOTOS.length})
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <section className="py-10 lg:py-14">
        <div className="wrap space-y-8">
          {activeTab === 'videos' ? (
            <>
              {/* Video Category Filters */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc video theo chủ đề">
                  {VIDEO_CATEGORIES.map((cat) => {
                    const count =
                      cat === 'Tất cả'
                        ? LIBRARY_VIDEOS.length
                        : LIBRARY_VIDEOS.filter((v) => v.category === cat).length;
                    const active = videoCat === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setVideoCat(cat);
                          setActiveVideoIndex(null);
                        }}
                        className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition border cursor-pointer ${
                          active
                            ? 'bg-[#221f1c] text-[#f6f1e7] border-[#221f1c]'
                            : 'bg-white text-[#3c342e] border-black/12 hover:border-black/35'
                        }`}
                      >
                        {cat} <span className="opacity-70 tabular-nums">({count})</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#5c5750]">
                  Bấm vào từng video để phát toàn màn hình &amp; vuốt chuyển nhanh
                </p>
              </div>

              {/* Video Reels Grid */}
              <div
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5"
                data-library-video-grid
              >
                {filteredVideos.map((vid, idx) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => setActiveVideoIndex(idx)}
                    className="group text-left rounded-2xl overflow-hidden bg-[#1c1916] border border-black/15 shadow-sm hover:shadow-xl transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8d3f28] cursor-pointer flex flex-col"
                    aria-label={`Phát video ${vid.title} (${vid.durationLabel})`}
                  >
                    <div className="relative w-full aspect-[9/14] bg-[#12100e] overflow-hidden">
                      <img
                        src={vid.poster}
                        alt={vid.title}
                        width={vid.width}
                        height={vid.height}
                        loading="lazy"
                        decoding="async"
                        className={`w-full h-full transition-transform duration-500 group-hover:scale-[1.04] ${
                          vid.orientation === 'horizontal' ? 'object-cover' : 'object-cover'
                        }`}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#12100e]/90 via-[#12100e]/15 to-transparent" />

                      {/* Top Badges */}
                      <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-[#1c1916]/80 backdrop-blur-sm border border-white/15 text-[10px] font-bold text-[#f6f1e7] truncate max-w-[70%]">
                          {vid.category}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-[11px] font-bold text-[#f6f1e7] tabular-nums shrink-0">
                          {!vid.hasAudio && <VolumeX className="w-3 h-3 text-[#d9a68b]" />}
                          {vid.durationLabel}
                        </span>
                      </div>

                      {/* Center Play Button */}
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#f6f1e7]/95 text-[#221f1c] flex items-center justify-center shadow-lg transition duration-200 group-hover:scale-110 group-hover:bg-[#8d3f28] group-hover:text-[#f6f1e7]">
                          <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
                        </span>
                      </div>

                      {/* Bottom Title */}
                      <div className="absolute bottom-0 inset-x-0 p-3 sm:p-3.5">
                        <p className="font-display text-xs sm:text-[13px] font-bold text-[#f6f1e7] leading-snug line-clamp-2">
                          {vid.title}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {/* Photo Category Filters */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc ảnh theo chủ đề">
                  {PHOTO_CATEGORIES.map((cat) => {
                    const count =
                      cat === 'Tất cả'
                        ? LIBRARY_PHOTOS.length
                        : LIBRARY_PHOTOS.filter((p) => p.category === cat).length;
                    const active = photoCat === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setPhotoCat(cat);
                          setVisiblePhotoCount(PHOTOS_PAGE_SIZE);
                          setActivePhotoIndex(null);
                        }}
                        className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition border cursor-pointer ${
                          active
                            ? 'bg-[#221f1c] text-[#f6f1e7] border-[#221f1c]'
                            : 'bg-white text-[#3c342e] border-black/12 hover:border-black/35'
                        }`}
                      >
                        {cat} <span className="opacity-70 tabular-nums">({count})</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#5c5750] tabular-nums">
                  Đang hiển thị {displayedPhotos.length} / {filteredPhotos.length} ảnh
                </p>
              </div>

              {/* Photo Masonry-feel Responsive Grid */}
              <div
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
                data-library-photo-grid
              >
                {displayedPhotos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setActivePhotoIndex(idx)}
                    className="group text-left rounded-xl overflow-hidden border border-black/10 bg-[#ebe3d5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8d3f28] cursor-pointer"
                    aria-label={`Phóng to ảnh: ${photo.caption}`}
                  >
                    <div className="relative w-full aspect-[4/3] overflow-hidden bg-[#dcd0bc]">
                      <img
                        src={photo.thumb}
                        alt={photo.caption}
                        width={photo.width}
                        height={photo.height}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                      <span
                        className="absolute bottom-2.5 right-2.5 bg-[#221f1c]/80 text-[#f6f1e7] p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        aria-hidden="true"
                      >
                        <Expand className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-white/80">
                      <span className="block text-[10px] uppercase tracking-wider font-bold text-[#8d3f28] truncate">
                        {photo.category}
                      </span>
                      <p className="text-xs text-[#221f1c] font-medium line-clamp-2 mt-0.5 leading-snug">
                        {photo.caption}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Pagination Controls */}
              {displayedPhotos.length < filteredPhotos.length && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setVisiblePhotoCount((c) => c + PHOTOS_PAGE_SIZE)}
                    className="btn btn--primary cursor-pointer"
                  >
                    Xem thêm{' '}
                    {Math.min(PHOTOS_PAGE_SIZE, filteredPhotos.length - displayedPhotos.length)} ảnh
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisiblePhotoCount(filteredPhotos.length)}
                    className="btn btn--secondary cursor-pointer"
                  >
                    Hiển thị tất cả ({filteredPhotos.length} ảnh)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Video Lightbox */}
      <VideoReelLightbox
        videos={filteredVideos}
        activeIndex={activeVideoIndex}
        onClose={() => setActiveVideoIndex(null)}
        onChangeIndex={setActiveVideoIndex}
      />

      {/* Photo Lightbox */}
      {currentPhoto && activePhotoIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#151311]/95 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh toàn màn hình"
          onClick={() => setActivePhotoIndex(null)}
        >
          <div
            className="flex items-center justify-between text-[#f6f1e7]"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs uppercase tracking-[0.16em] text-[#d9a68b] font-semibold">
              {currentPhoto.category} · {activePhotoIndex + 1}/{filteredPhotos.length}
            </span>
            <button
              type="button"
              onClick={() => setActivePhotoIndex(null)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Đóng xem ảnh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="flex-1 min-h-0 flex items-center justify-center relative my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                setActivePhotoIndex(
                  (i) => (i === null ? null : (i - 1 + filteredPhotos.length) % filteredPhotos.length)
                )
              }
              className="absolute left-1 sm:left-4 p-2.5 rounded-full bg-black/60 hover:bg-[#8d3f28] text-white transition cursor-pointer"
              aria-label="Ảnh trước"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <img
              src={currentPhoto.src}
              alt={currentPhoto.caption}
              className="max-h-[76vh] max-w-[90vw] object-contain rounded-lg shadow-2xl"
            />

            <button
              type="button"
              onClick={() =>
                setActivePhotoIndex((i) => (i === null ? null : (i + 1) % filteredPhotos.length))
              }
              className="absolute right-1 sm:right-4 p-2.5 rounded-full bg-black/60 hover:bg-[#8d3f28] text-white transition cursor-pointer"
              aria-label="Ảnh tiếp theo"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          <div
            className="text-center text-sm text-[#e8e1d7] max-w-2xl mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-medium">{currentPhoto.caption}</p>
            <p className="text-xs text-[#a8a096] mt-1">
              Ảnh thực tế SEEME Homestay · Thôn Lô Lô Chải, Lũng Cú
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
