'use client';

import React, { useMemo, useState } from 'react';
import { Star, ExternalLink, MapPin, ThumbsUp, ChevronDown, ChevronUp } from 'lucide-react';

export interface PublicReviewItem {
  id: number;
  authorName: string;
  sourcePlatform: string;
  sourceLabel: string;
  sourceDate: string;
  rating: number;
  quote: string;
}

interface GuestReviewsSectionProps {
  reviews: PublicReviewItem[];
  googleMapsUrl: string;
  facebookUrl: string;
  googleMapsRating: number;
  googleMapsReviewCount: number;
  facebookRecommendPercent: number;
  facebookReviewCount: number;
}

type FilterKey = 'ALL' | 'GOOGLE_MAPS' | 'FACEBOOK';

const INITIAL_VISIBLE_ALL = 6;

export function GuestReviewsSection({
  reviews,
  googleMapsUrl,
  facebookUrl,
  googleMapsRating,
  googleMapsReviewCount,
  facebookRecommendPercent,
  facebookReviewCount,
}: GuestReviewsSectionProps) {
  const [activeFilter, setActiveFilter] = useState<FilterKey>('ALL');
  const [expanded, setExpanded] = useState(false);

  const counts = useMemo(() => {
    const gmaps = reviews.filter((r) => r.sourcePlatform === 'GOOGLE_MAPS').length;
    const fb = reviews.filter((r) => r.sourcePlatform !== 'GOOGLE_MAPS').length;
    return { all: reviews.length, gmaps, fb };
  }, [reviews]);

  const filtered = useMemo(() => {
    if (activeFilter === 'GOOGLE_MAPS') {
      return reviews.filter((r) => r.sourcePlatform === 'GOOGLE_MAPS');
    }
    if (activeFilter === 'FACEBOOK') {
      return reviews.filter((r) => r.sourcePlatform !== 'GOOGLE_MAPS');
    }
    // Interleave Google Maps and Facebook slightly when showing ALL so both platforms appear immediately
    const gmaps = reviews.filter((r) => r.sourcePlatform === 'GOOGLE_MAPS');
    const fb = reviews.filter((r) => r.sourcePlatform !== 'GOOGLE_MAPS');
    const mixed: PublicReviewItem[] = [];
    const maxLen = Math.max(gmaps.length, fb.length);
    for (let i = 0; i < maxLen; i++) {
      if (gmaps[i]) mixed.push(gmaps[i]);
      if (fb[i]) mixed.push(fb[i]);
    }
    return mixed;
  }, [reviews, activeFilter]);

  const visibleReviews =
    expanded || filtered.length <= INITIAL_VISIBLE_ALL
      ? filtered
      : filtered.slice(0, INITIAL_VISIBLE_ALL);
  const remainingCount = filtered.length - visibleReviews.length;

  return (
    <section className="section py-14 lg:py-20" id="cam-nhan" aria-labelledby="rev-h">
      <div className="wrap space-y-8">
        {/* Editorial Heading + Verified Platform Scorecards */}
        <div className="grid lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7 space-y-2.5">
            <span className="text-xs uppercase tracking-[0.18em] text-[#8d3f28] font-semibold">
              Cảm nhận thực tế từ khách lưu trú
            </span>
            <h2
              id="rev-h"
              className="font-display text-2xl sm:text-3xl lg:text-[36px] font-extrabold text-[#221f1c] leading-snug tracking-tight"
            >
              Đánh giá thực tế trên Google Maps & Facebook Fanpage
            </h2>
            <p className="text-sm sm:text-[15px] text-[#47423c] leading-relaxed max-w-2xl">
              Tổng hợp nhận xét công khai từ khách đã lưu trú tại SEEME Homestay trên cả Google Maps
              và Facebook Fanpage.
            </p>
          </div>

          <div className="lg:col-span-5 grid sm:grid-cols-2 gap-3">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-white border border-black/10 hover:border-[#8d3f28]/50 rounded-xl p-4 transition flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#221f1c]">
                  <MapPin className="w-3.5 h-3.5 text-[#8d3f28]" />
                  Google Maps
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-[#5c5750] group-hover:text-[#8d3f28] transition" />
              </div>
              <div className="flex items-baseline gap-2">
                <strong className="font-display text-2xl font-extrabold text-[#221f1c] tabular-nums">
                  {googleMapsRating.toFixed(1)}
                </strong>
                <span className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${googleMapsRating} trên 5 sao`}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </span>
              </div>
              <span className="text-xs text-[#5c5750] group-hover:text-[#8d3f28] transition">
                {googleMapsReviewCount} đánh giá công khai →
              </span>
            </a>

            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-white border border-black/10 hover:border-[#8d3f28]/50 rounded-xl p-4 transition flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#221f1c]">
                  <ThumbsUp className="w-3.5 h-3.5 text-[#8d3f28]" />
                  Facebook Fanpage
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-[#5c5750] group-hover:text-[#8d3f28] transition" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <strong className="font-display text-2xl font-extrabold text-[#221f1c] tabular-nums">
                  {facebookRecommendPercent}%
                </strong>
                <span className="text-xs font-semibold text-[#5c5750]">đề xuất</span>
              </div>
              <span className="text-xs text-[#5c5750] group-hover:text-[#8d3f28] transition">
                {facebookReviewCount} đánh giá trên Fanpage →
              </span>
            </a>
          </div>
        </div>

        {/* Platform Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc đánh giá theo nguồn">
            {(
              [
                ['ALL', `Tất cả (${counts.all})`],
                ['GOOGLE_MAPS', `Google Maps (${counts.gmaps})`],
                ['FACEBOOK', `Facebook Fanpage (${counts.fb})`],
              ] as [FilterKey, string][]
            ).map(([key, label]) => {
              const isSelected = activeFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveFilter(key);
                    setExpanded(false);
                  }}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#221f1c] text-[#f6f1e7] border-[#221f1c]'
                      : 'bg-white text-[#47423c] border-black/15 hover:border-[#8d3f28] hover:text-[#221f1c]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reviews Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {visibleReviews.map((rev) => {
            const isGmaps = rev.sourcePlatform === 'GOOGLE_MAPS';
            const stars = Math.min(5, Math.max(1, rev.rating || 5));
            return (
              <blockquote
                key={rev.id}
                className="bg-white border border-black/10 rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-0.5 text-amber-500"
                      aria-label={`${stars} trên 5 sao`}
                    >
                      {Array.from({ length: stars }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-current" />
                      ))}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        isGmaps
                          ? 'bg-[#f6f1e7] text-[#8d3f28] border-[#8d3f28]/25'
                          : 'bg-[#f4f2ee] text-[#47423c] border-black/10'
                      }`}
                    >
                      {isGmaps ? (
                        <>
                          <MapPin className="w-3 h-3" />
                          Google Maps
                        </>
                      ) : (
                        <>
                          <ThumbsUp className="w-3 h-3" />
                          Facebook
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-[#221f1c] leading-relaxed text-[15px] sm:text-base">
                    “{rev.quote}”
                  </p>
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#47423c] pt-3 border-t border-black/10">
                  <strong className="text-sm font-semibold text-[#221f1c] not-italic">
                    {rev.authorName}
                  </strong>
                  <span>
                    {rev.sourceLabel} · {rev.sourceDate}
                  </span>
                </footer>
              </blockquote>
            );
          })}
        </div>

        {/* Expand / Collapse + Direct External Links */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div>
            {filtered.length > INITIAL_VISIBLE_ALL && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="btn btn--secondary text-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                {expanded ? (
                  <>
                    Thu gọn đánh giá
                    <ChevronUp className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Xem thêm {remainingCount} đánh giá khác
                    <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#8d3f28] hover:underline inline-flex items-center gap-1"
            >
              Xem toàn bộ {googleMapsReviewCount} đánh giá trên Google Maps →
            </a>
            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#47423c] hover:text-[#8d3f28] hover:underline inline-flex items-center gap-1"
            >
              Xem trên Facebook Fanpage →
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
