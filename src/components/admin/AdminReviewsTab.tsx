'use client';

import React, { useMemo, useState } from 'react';
import { Star, Plus, Trash2, Eye, EyeOff, Pencil, Check, X, MapPin } from 'lucide-react';
import type { AdminReviewRecord } from './AdminTypes';
import type { AllSiteSettings } from '@/lib/settings';

type PlatformFilter = 'ALL' | 'GOOGLE_MAPS' | 'FACEBOOK';

export function AdminReviewsTab({
  reviews,
  settings,
  onReload,
}: {
  reviews: AdminReviewRecord[];
  settings: AllSiteSettings | null;
  onReload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<PlatformFilter>('ALL');
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Summary metrics (editable in brand settings)
  const [gmapsRating, setGmapsRating] = useState(
    String(settings?.brand.googleMapsRating ?? 4.8)
  );
  const [gmapsCount, setGmapsCount] = useState(
    String(settings?.brand.googleMapsReviewCount ?? 137)
  );
  const [fbPercent, setFbPercent] = useState(
    String(settings?.brand.facebookRecommendPercent ?? 100)
  );
  const [fbCount, setFbCount] = useState(
    String(settings?.brand.facebookReviewCount ?? 16)
  );

  // Create form state
  const [authorName, setAuthorName] = useState('');
  const [sourcePlatform, setSourcePlatform] = useState<'GOOGLE_MAPS' | 'FACEBOOK'>('GOOGLE_MAPS');
  const [sourceDate, setSourceDate] = useState('');
  const [rating, setRating] = useState(5);
  const [quote, setQuote] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<{
    authorName: string;
    sourcePlatform: 'GOOGLE_MAPS' | 'FACEBOOK';
    sourceDate: string;
    rating: number;
    quote: string;
    sortOrder: number;
  } | null>(null);

  const counts = useMemo(() => {
    const gmaps = reviews.filter((r) => r.sourcePlatform === 'GOOGLE_MAPS').length;
    const fb = reviews.filter((r) => r.sourcePlatform !== 'GOOGLE_MAPS').length;
    const published = reviews.filter((r) => r.isPublished).length;
    return { all: reviews.length, gmaps, fb, published };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (filter === 'ALL') return reviews;
    if (filter === 'GOOGLE_MAPS') {
      return reviews.filter((r) => r.sourcePlatform === 'GOOGLE_MAPS');
    }
    return reviews.filter((r) => r.sourcePlatform !== 'GOOGLE_MAPS');
  }, [reviews, filter]);

  async function handleSaveSummary(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const parsedRating = Math.min(5, Math.max(1, Number(gmapsRating) || 4.8));
      const parsedGmapsCount = Math.max(0, Math.round(Number(gmapsCount) || 0));
      const parsedFbPercent = Math.min(100, Math.max(0, Math.round(Number(fbPercent) || 100)));
      const parsedFbCount = Math.max(0, Math.round(Number(fbCount) || 0));

      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'brand',
          value: {
            googleMapsRating: Number(parsedRating.toFixed(1)),
            googleMapsReviewCount: parsedGmapsCount,
            facebookRecommendPercent: parsedFbPercent,
            facebookReviewCount: parsedFbCount,
          },
        }),
      });
      if (!res.ok) {
        setMsg('Không thể lưu chỉ số tổng hợp đánh giá.');
        return;
      }
      setMsg('Đã lưu chỉ số Google Maps & Facebook hiển thị trên trang chủ.');
      await onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!authorName.trim() || !quote.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: authorName.trim(),
          sourcePlatform,
          sourceDate: sourceDate.trim() || 'Gần đây',
          rating,
          quote: quote.trim(),
          isPublished: true,
          sortOrder: reviews.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg(json.error || 'Không thể thêm đánh giá.');
        return;
      }
      setAuthorName('');
      setSourceDate('');
      setRating(5);
      setQuote('');
      setMsg('Đã thêm đánh giá mới lên trang chủ.');
      await onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublish(rev: AdminReviewRecord) {
    setMsg(null);
    const res = await fetch('/api/admin/reviews', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rev.id, isPublished: !rev.isPublished }),
    });
    if (res.ok) {
      setMsg(
        !rev.isPublished
          ? `Đã hiển thị đánh giá của ${rev.authorName}.`
          : `Đã ẩn đánh giá của ${rev.authorName}.`
      );
      await onReload();
    }
  }

  function startEdit(rev: AdminReviewRecord) {
    setEditingId(rev.id);
    setEditDraft({
      authorName: rev.authorName,
      sourcePlatform: rev.sourcePlatform === 'GOOGLE_MAPS' ? 'GOOGLE_MAPS' : 'FACEBOOK',
      sourceDate: rev.sourceDate,
      rating: rev.rating || 5,
      quote: rev.quote,
      sortOrder: rev.sortOrder,
    });
  }

  async function handleSaveEdit(id: number) {
    if (!editDraft) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...editDraft }),
      });
      if (!res.ok) {
        setMsg('Không thể cập nhật đánh giá.');
        return;
      }
      setEditingId(null);
      setEditDraft(null);
      setMsg('Đã cập nhật nội dung đánh giá.');
      await onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(rev: AdminReviewRecord) {
    if (!window.confirm(`Xóa đánh giá của "${rev.authorName}"?`)) return;
    setMsg(null);
    const res = await fetch(`/api/admin/reviews?id=${rev.id}`, { method: 'DELETE' });
    if (res.ok) {
      setMsg(`Đã xóa đánh giá của ${rev.authorName}.`);
      await onReload();
    }
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* Summary Stats Settings */}
      <form
        onSubmit={handleSaveSummary}
        className="bg-white rounded-xl border border-black/10 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg text-[#221f1c]">
              Chỉ số tổng hợp Google Maps & Facebook
            </h3>
            <p className="text-xs text-[#5c5750]">
              Cập nhật điểm sao và tổng số lượt đánh giá hiển thị ở mục Câu chuyện và mục Cảm nhận
              trên trang chủ.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn btn--primary text-xs py-2 px-4"
          >
            Lưu chỉ số
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Điểm Google Maps (1–5)</span>
            <input
              type="number"
              step="0.1"
              min="1"
              max="5"
              value={gmapsRating}
              onChange={(e) => setGmapsRating(e.target.value)}
              className="seeme-input h-[40px]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Tổng lượt Google Maps</span>
            <input
              type="number"
              min="0"
              value={gmapsCount}
              onChange={(e) => setGmapsCount(e.target.value)}
              className="seeme-input h-[40px]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Tỷ lệ đề xuất Facebook (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={fbPercent}
              onChange={(e) => setFbPercent(e.target.value)}
              className="seeme-input h-[40px]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Tổng lượt Facebook Fanpage</span>
            <input
              type="number"
              min="0"
              value={fbCount}
              onChange={(e) => setFbCount(e.target.value)}
              className="seeme-input h-[40px]"
            />
          </label>
        </div>
      </form>

      {/* Add New Review Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-xl border border-black/10 p-5 space-y-4"
      >
        <div>
          <h3 className="font-display text-lg text-[#221f1c] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#8d3f28]" />
            Thêm đánh giá mới (Google Maps / Facebook)
          </h3>
          <p className="text-xs text-[#5c5750]">
            Dán nguyên văn đánh giá thực tế của khách từ Google Maps hoặc Facebook Fanpage để hiển
            thị lên trang chủ.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Tên khách hàng *</span>
            <input
              type="text"
              required
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Minh Anh"
              className="seeme-input h-[40px]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Nguồn đánh giá</span>
            <select
              value={sourcePlatform}
              onChange={(e) =>
                setSourcePlatform(e.target.value as 'GOOGLE_MAPS' | 'FACEBOOK')
              }
              className="seeme-input h-[40px]"
            >
              <option value="GOOGLE_MAPS">Google Maps</option>
              <option value="FACEBOOK">Facebook Fanpage</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Số sao</span>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="seeme-input h-[40px]"
            >
              <option value={5}>5 sao (★★★★★)</option>
              <option value={4}>4 sao (★★★★)</option>
              <option value={3}>3 sao (★★★)</option>
              <option value={2}>2 sao (★★)</option>
              <option value={1}>1 sao (★)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#5c5750] block">Thời gian hiển thị</span>
            <input
              type="text"
              value={sourceDate}
              onChange={(e) => setSourceDate(e.target.value)}
              placeholder="Ví dụ: 2 tuần trước hoặc 15/11/2026"
              className="seeme-input h-[40px]"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-[#5c5750] block">Nội dung đánh giá *</span>
          <textarea
            required
            rows={3}
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="Nhập nguyên văn nhận xét của khách lưu trú..."
            className="seeme-input py-2.5"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="btn btn--primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm đánh giá
          </button>
        </div>
      </form>

      {/* Filter Tabs + List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['ALL', `Tất cả (${counts.all})`],
                ['GOOGLE_MAPS', `Google Maps (${counts.gmaps})`],
                ['FACEBOOK', `Facebook Fanpage (${counts.fb})`],
              ] as [PlatformFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                  filter === id
                    ? 'bg-[#221f1c] text-[#f6f1e7] border-[#221f1c]'
                    : 'bg-white text-[#47423c] border-black/15 hover:border-[#8d3f28]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#5c5750]">
            Đang hiển thị công khai: <strong>{counts.published}</strong>/{counts.all} đánh giá
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {filteredReviews.map((rev) => {
            const isGmaps = rev.sourcePlatform === 'GOOGLE_MAPS';
            const isEditing = editingId === rev.id && editDraft;

            return (
              <div
                key={rev.id}
                className={`bg-white rounded-xl border p-4 space-y-3 transition ${
                  rev.isPublished ? 'border-black/10' : 'border-dashed border-black/20 opacity-70'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-3 text-xs">
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editDraft.authorName}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, authorName: e.target.value })
                        }
                        className="seeme-input h-[38px]"
                      />
                      <select
                        value={editDraft.sourcePlatform}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            sourcePlatform: e.target.value as 'GOOGLE_MAPS' | 'FACEBOOK',
                          })
                        }
                        className="seeme-input h-[38px]"
                      >
                        <option value="GOOGLE_MAPS">Google Maps</option>
                        <option value="FACEBOOK">Facebook Fanpage</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editDraft.sourceDate}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, sourceDate: e.target.value })
                        }
                        placeholder="Thời gian"
                        className="seeme-input h-[38px]"
                      />
                      <select
                        value={editDraft.rating}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, rating: Number(e.target.value) })
                        }
                        className="seeme-input h-[38px]"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} sao
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={editDraft.sortOrder}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, sortOrder: Number(e.target.value) })
                        }
                        placeholder="Thứ tự"
                        className="seeme-input h-[38px]"
                      />
                    </div>
                    <textarea
                      rows={4}
                      value={editDraft.quote}
                      onChange={(e) => setEditDraft({ ...editDraft, quote: e.target.value })}
                      className="seeme-input py-2"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft(null);
                        }}
                        className="btn btn--secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSaveEdit(rev.id)}
                        className="btn btn--primary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Lưu
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                            isGmaps
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          {isGmaps && <MapPin className="w-3 h-3" />}
                          {isGmaps ? 'Google Maps' : 'Facebook'}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: rev.rating || 5 }).map((_, i) => (
                            <Star key={i} className="w-3.5 h-3.5 fill-current" />
                          ))}
                        </span>
                        {!rev.isPublished && (
                          <span className="text-[11px] px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 font-medium">
                            Đang ẩn
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#5c5750] tabular-nums">
                        #{rev.sortOrder}
                      </span>
                    </div>

                    <p className="text-xs sm:text-[13px] text-[#221f1c] leading-relaxed">
                      “{rev.quote}”
                    </p>

                    <div className="pt-2.5 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <strong className="text-[#221f1c]">{rev.authorName}</strong>
                        <span className="text-[#5c5750]"> · {rev.sourceDate}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleTogglePublish(rev)}
                          title={rev.isPublished ? 'Ẩn khỏi trang chủ' : 'Hiển thị lên trang chủ'}
                          className="p-1.5 rounded-lg border border-black/10 hover:bg-[#faf7f1] text-[#47423c]"
                        >
                          {rev.isPublished ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(rev)}
                          title="Chỉnh sửa"
                          className="p-1.5 rounded-lg border border-black/10 hover:bg-[#faf7f1] text-[#47423c]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(rev)}
                          title="Xóa"
                          className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
