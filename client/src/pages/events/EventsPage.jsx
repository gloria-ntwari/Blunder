import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock3, Search, X, ChevronRight, Pencil, Plus, Trash2, Save, Timer, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api.js';
import { useAuthStore } from '../../store/authStore.js';
import Modal from '../../components/layout/Modal.jsx';
import ConfirmModal from '../../components/layout/ConfirmModal.jsx';
import ReactDOM from 'react-dom';

const categories = [
  { id: 'all', label: 'All stalls' },
  { id: 'food', label: 'Food' },
  { id: 'drinks', label: 'Drinks' },
  { id: 'clothes', label: 'Clothes & gifts' },
  { id: 'other', label: 'Other' },
];
const colors = { food: '#2383c9', drinks: '#f97316', clothes: '#1a2b49', other: '#64748b' };
const dateKey = (value) => String(value || '').slice(0, 10);
const timeText = (value) => value ? String(value).slice(0, 5) : '—';
const localDateTime = (date, time) => {
  const [year, month, day] = dateKey(date).split('-').map(Number);
  const [hour, minute] = timeText(time).split(':').map(Number);
  return new Date(year, month - 1, day, hour || 0, minute || 0).getTime();
};
const stallHours = (stall, day) => ({ opens_at: stall.opens_at || day?.opens_at, closes_at: stall.closes_at || day?.closes_at });
const formatDay = (value) => new Date(`${dateKey(value)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const emptyStall = { name: '', category: 'food', hook: '', marker_image_url: '', description: '', opens_at: '', closes_at: '', prices: [], images: [], map_x: 50, map_y: 48 };
const fieldClass = 'w-full rounded-lg border border-slate-200 bg-[#f8fafb] px-3.5 py-2.5 text-sm text-[#0f172a] outline-none focus:border-[#2383c9]';

function Countdown({ days }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const activeDay = days.find((day) => {
    const start = localDateTime(day.event_date, day.opens_at);
    return now >= start && now < localDateTime(day.event_date, day.closes_at);
  });
  const nextDay = days
    .map((day) => ({ day, start: localDateTime(day.event_date, day.opens_at) }))
    .filter(({ start }) => start > now)
    .sort((a, b) => a.start - b.start)[0];
  if (!activeDay && !nextDay) return null;
  const targetTime = activeDay ? localDateTime(activeDay.event_date, activeDay.closes_at) : nextDay.start;
  const remaining = Math.max(0, Math.floor((targetTime - now) / 1000));
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  return <div className="flex items-center gap-2 rounded-lg border border-white/70 bg-white px-3 py-2 text-[#1a2b49] shadow-sm"><Timer size={17} className="shrink-0 text-[#2383c9]"/><div className="whitespace-nowrap"><p className="text-[10px] leading-3 text-[#64748b]">{activeDay ? 'Market closes in' : 'Market opens in'}</p><p className="text-sm font-bold tabular-nums">{hours > 0 ? `${hours}h ` : ''}{String(minutes).padStart(2, '0')}m {String(seconds).padStart(2, '0')}s</p></div></div>;
}

function RatingStars({ value = 0, size = 14 }) {
  const rating = Math.max(0, Math.min(5, Number(value) || 0));
  return <span className="inline-flex items-center" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
    {Array.from({ length: 5 }, (_, index) => {
      const fill = Math.max(0, Math.min(1, rating - index)) * 100;
      return <span className="relative inline-flex" key={index} style={{ width: size, height: size }}>
        <Star size={size} className="absolute inset-0 text-slate-300" />
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill}%` }}><Star size={size} className="max-w-none fill-[#f97316] text-[#f97316]" /></span>
      </span>;
    })}
  </span>;
}

function MarketMap({ stalls, selected, onSelect, editable, onPosition }) {
  const [placing, setPlacing] = useState(null);
  const locate = (event) => {
    if (!placing) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    onPosition(placing, Math.round((event.clientX - bounds.left) / bounds.width * 100), Math.round((event.clientY - bounds.top) / bounds.height * 100));
    setPlacing(null);
  };
  return <div className="overflow-hidden rounded-lg border border-slate-200/70 bg-white p-3 shadow-xs sm:p-5">
    <div className={`relative aspect-[1.16/1] overflow-hidden rounded-lg border border-slate-200/70 bg-[#f8fafb] ${placing ? 'cursor-crosshair' : ''}`} onClick={locate}>
      <div className="absolute inset-x-[18%] top-[7%] flex h-[9%] items-center justify-center rounded-xl border-2 border-[#d6e0d8] bg-white/90 text-xs font-bold tracking-[.15em] text-[#425e4c] sm:text-sm">SCHLOSS · CASTLE</div>
      <div className="absolute bottom-[13%] left-[5%] right-[5%] border-t-2 border-dashed border-[#a7b8aa]" />
      <div className="absolute bottom-[9%] left-1/2 -translate-x-1/2 rounded-full bg-[#fffefa] px-3 text-[10px] font-semibold tracking-[.2em] text-[#738879] sm:text-xs">ENTRANCE</div>
      <div className="absolute bottom-[2%] left-1/2 -translate-x-1/2 text-[10px] tracking-[.2em] text-[#8d9e91] sm:text-xs">ROAD</div>
      <div className="absolute left-[4%] top-[23%] flex h-[46%] w-[13%] items-center justify-center rounded-xl border-2 border-[#d6e0d8] bg-white/80 text-center text-[9px] font-semibold text-[#718476] sm:text-xs">DINING<br />HALL</div>
      <div className="absolute right-[4%] top-[26%] flex h-[23%] w-[17%] items-center justify-center rounded-lg border-2 border-slate-200 bg-white text-center text-[10px] font-semibold text-[#64748b] sm:text-xs">WURST</div>
      <div className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-dashed border-[#f97316] bg-white text-[9px] font-bold uppercase text-[#f97316] sm:h-14 sm:w-14 sm:text-[10px]">Fire</div>
      {stalls.filter((stall) => stall.map_x != null && stall.map_y != null).map((stall) => {
        const isSelected = selected?.id === stall.id;
        return <button key={stall.id} type="button" title={stall.name} onClick={(event) => { event.stopPropagation(); if (editable && placing) setPlacing(stall.id); else onSelect(stall); }} style={{ left: `${stall.map_x}%`, top: `${stall.map_y}%`, backgroundColor: stall.marker_image_url ? '#ffffff' : colors[stall.category] || colors.other, borderColor: isSelected ? '#1a2b49' : 'rgba(255,255,255,.8)' }} className={`absolute z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-md border-2 text-[10px] font-bold text-white shadow-sm transition hover:z-20 hover:scale-110 sm:h-10 sm:w-10 sm:text-xs ${isSelected ? 'ring-2 ring-[#1a2b49] ring-offset-2' : ''}`}>{stall.marker_image_url ? <img src={stall.marker_image_url} alt="" className="h-full w-full object-cover" /> : stalls.filter((item) => item.map_x != null && item.map_y != null).findIndex((item) => item.id === stall.id) + 1}</button>;
      })}
      {placing && <div className="absolute inset-x-3 top-3 z-20 rounded-lg bg-[#1a2b49] px-3 py-2 text-center text-xs font-semibold text-white sm:text-sm">Click the map to place the stall · <button type="button" onClick={(event) => { event.stopPropagation(); setPlacing(null); }} className="underline">Cancel</button></div>}
    </div>
    {editable && <div className="mt-3 flex flex-wrap items-center gap-2"><label className="text-xs font-medium text-[#64748b]" htmlFor="stall-placement">Move a stall</label><select id="stall-placement" value={placing || ''} onChange={(event) => setPlacing(event.target.value || null)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0f172a]"><option value="">Choose a stall…</option>{stalls.map((stall) => <option key={stall.id} value={stall.id}>{stall.name}</option>)}</select>{placing && <span className="text-xs text-[#64748b]">Click its new position on the map.</span>}</div>}
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs text-[#64748b] sm:text-sm">{categories.slice(1).map(({ id, label }) => <span key={id} className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[id] }} />{label}</span>)}<span className="ml-auto">Faded stalls are currently closed</span></div>
  </div>;
}

function StallModal({ stall, onClose, canManage = false, onEdit, onDelete, onRated }) {
  const [image, setImage] = useState(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  if (!stall) return null;
  const prices = Array.isArray(stall.prices) ? stall.prices : [];
  const submitRating = async (rating) => {
    setRatingBusy(true);
    try {
      const { data } = await api.put(`/christmas-market/stalls/${stall.id}/rating`, { rating });
      onRated?.(stall.id, data);
      toast.success('Your rating has been saved');
    } catch (error) { toast.error(error.response?.data?.message || 'Could not save your rating'); }
    finally { setRatingBusy(false); }
  };
  return <>{<Modal onClose={onClose} maxWidth="max-w-xl"><div className="p-6 font-sans sm:p-7"><div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4"><div><h2 className="text-xl font-bold text-[#0f172a]">{stall.name}</h2><p className="mt-1 text-sm text-[#64748b]">{stall.hook}</p></div><div className="flex items-start gap-1">{canManage && <><button onClick={onEdit} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" title="Edit stall" aria-label="Edit stall"><Pencil size={17}/></button><button onClick={onDelete} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete stall" aria-label="Delete stall"><Trash2 size={17}/></button></>}<button onClick={onClose} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" aria-label="Close"><X size={18} /></button></div></div><div className="mt-4 flex flex-wrap gap-4 text-xs text-[#64748b]"><span className="rounded-full bg-[#e4f2fe] px-2.5 py-1 font-semibold capitalize text-[#2383c9]">{stall.category}</span><span>{isStallOpen(stall) ? 'Open' : 'Closed'}</span><span>Open {timeText(stall.opens_at || stall.market_opens_at)} to {timeText(stall.closes_at || stall.market_closes_at)}</span></div><div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-[#f8fafb] px-3 py-2"><RatingStars value={stall.average_rating} size={17}/><span className="text-sm font-semibold text-[#0f172a]">{stall.rating_count ? Number(stall.average_rating).toFixed(1) : 'No ratings'}</span>{stall.rating_count > 0 && <span className="text-xs text-[#64748b]">({stall.rating_count} {stall.rating_count === 1 ? 'rating' : 'ratings'})</span>}</div><p className="mt-4 text-sm leading-6 text-[#334155]">{stall.description || stall.hook || 'More details coming soon.'}</p>{stall.images?.length > 0 && <div className="mt-4 grid grid-cols-2 gap-3">{stall.images.map((url, index) => <button key={`${url}-${index}`} onClick={() => setImage(url)} className="overflow-hidden rounded-lg border border-slate-200"><img src={url} alt={`${stall.name} ${index + 1}`} className="h-32 w-full object-cover hover:opacity-90" /></button>)}</div>}{prices.length > 0 && <div className="mt-5"><h3 className="text-sm font-semibold text-[#0f172a]">Things you’ll find here</h3><div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">{prices.map((item, index) => <div className="flex justify-between gap-4 py-3 text-sm" key={`${item.name}-${index}`}><span className="text-[#334155]">{item.name}</span><span className="font-semibold text-[#0f172a]">{item.price}</span></div>)}</div></div>}<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="text-sm font-semibold text-[#0f172a]">Rate this stall</h3><p className="mt-1 text-xs text-[#64748b]">Your rating helps others find their favourites. You can update it later.</p><div className="mt-2 flex items-center gap-1" role="group" aria-label="Choose a rating from 1 to 5 stars">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" disabled={ratingBusy} onClick={() => submitRating(value)} className="rounded-md p-1 text-[#f97316] transition hover:bg-orange-50 disabled:opacity-50" aria-label={`Rate ${value} out of 5 stars`}><Star size={23} className={Number(stall.user_rating) >= value ? 'fill-[#f97316]' : ''}/></button>)}<span className="ml-2 text-xs text-[#64748b]">{stall.user_rating ? `Your rating: ${stall.user_rating}/5` : 'Select 1–5 stars'}</span></div></div></div></Modal>}{image && ReactDOM.createPortal(<div className="fixed inset-0 z-[11000] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-black p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Full-screen stall image" onClick={() => setImage(null)}><button type="button" onClick={() => setImage(null)} className="absolute right-4 top-4 z-10 rounded-full bg-[#1a2b49] p-3 text-white shadow-lg hover:bg-[#263b60]" aria-label="Close full-screen image"><X size={22}/></button><img src={image} alt={`${stall.name} enlarged`} className="max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] object-contain sm:max-h-[calc(100dvh-4rem)] sm:max-w-[calc(100vw-4rem)]" onClick={(event) => event.stopPropagation()} /></div>, document.body)}</>;
}

function isStallOpen(stall) {
  return Boolean(stall.is_open);
}

function AdminModal({ market, onClose, onSaved, onStallsChanged, initialStallId }) {
  const [tab, setTab] = useState('stalls');
  const [days, setDays] = useState(market.days.map((day) => ({ ...day, event_date: dateKey(day.event_date), opens_at: timeText(day.opens_at), closes_at: timeText(day.closes_at) })));
  const [settings, setSettings] = useState({ ...market.settings, last_day: dateKey(market.settings.last_day) });
  const [stalls, setStalls] = useState(market.stalls.map((stall) => ({ ...stall, opens_at: stall.opens_at ? timeText(stall.opens_at) : '', closes_at: stall.closes_at ? timeText(stall.closes_at) : '', pricesText: (stall.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') })));
  const [selected, setSelected] = useState(() => {
    const stall = market.stalls.find((item) => item.id === initialStallId);
    return stall ? { ...stall, pricesText: (stall.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') } : null;
  });
  const [pendingFiles, setPendingFiles] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const [markerImageFile, setMarkerImageFile] = useState(null);
  const [markerImagePreview, setMarkerImagePreview] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const urls = pendingFiles.map((file) => URL.createObjectURL(file));
    setPreviewUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [pendingFiles]);
  useEffect(() => {
    if (!markerImageFile) { setMarkerImagePreview(''); return undefined; }
    const url = URL.createObjectURL(markerImageFile);
    setMarkerImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [markerImageFile]);
  const saveMarket = async () => {
    setBusy(true);
    try { const { data } = await api.put('/christmas-market', { settings, days: days.map(({ event_date, opens_at, closes_at }) => ({ event_date, opens_at, closes_at })) }); onSaved(data); toast.success('Market hours saved'); }
    catch (e) { toast.error(e.response?.data?.message || 'Could not save market hours'); }
    finally { setBusy(false); }
  };
  const saveStall = async () => {
    if (!selected?.name?.trim()) return toast.error('Add a stall name first');
    if ((selected.images || []).length + pendingFiles.length > 5) return toast.error('A stall can have at most 5 images');
    const payload = { ...selected, prices: selected.pricesText.split('\n').filter(Boolean).map((line) => { const [name, ...price] = line.split('='); return { name: name.trim(), price: price.join('=').trim() || 'Ask at stall' }; }) };
    const body = new FormData();
    for (const [key, value] of Object.entries(payload)) body.append(key, ['prices', 'images'].includes(key) ? JSON.stringify(value || []) : value ?? '');
    pendingFiles.forEach((file) => body.append('images', file));
    if (markerImageFile) body.append('marker_image', markerImageFile);
    setBusy(true);
    try { const { data } = selected.id ? await api.put(`/christmas-market/stalls/${selected.id}`, body) : await api.post('/christmas-market/stalls', body); const saved = { ...data, pricesText: payload.prices.map((p) => `${p.name} = ${p.price}`).join('\n') }; setStalls((old) => selected.id ? old.map((item) => item.id === data.id ? saved : item) : [...old, saved]); onStallsChanged?.({ type: 'upsert', stall: data }); setSelected(null); setPendingFiles([]); setMarkerImageFile(null); toast.success('Stall saved'); }
    catch (e) { toast.error(e.response?.data?.message || 'Could not save stall'); }
    finally { setBusy(false); }
  };
  const deleteStall = async () => {
    const stall = confirmDelete;
    if (!stall) return;
    try { await api.delete(`/christmas-market/stalls/${stall.id}`); setStalls((old) => old.filter((item) => item.id !== stall.id)); onStallsChanged?.({ type: 'delete', id: stall.id }); setConfirmDelete(null); toast.success('Stall deleted'); }
    catch (e) { toast.error(e.response?.data?.message || 'Could not delete stall'); }
  };
const selectedImageUrls = selected?.images || [];
  const removeImage = (index) => setSelected({ ...selected, images: selected.images.filter((_, i) => i !== index) });
  const sharedAction = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a2b49] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#14223b] disabled:opacity-50';
  return <>
    <Modal onClose={onClose} maxWidth="max-w-3xl"><div className="font-sans">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Super admin</p><h2 className="text-lg font-bold text-[#0f172a]">Manage Christmas market</h2></div><button onClick={onClose} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" aria-label="Close"><X size={18}/></button></div>
      <div className="flex gap-2 border-b border-slate-100 px-6 py-3"><button onClick={() => { setSelected(null); setPendingFiles([]); setMarkerImageFile(null); setTab('stalls'); }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'stalls' ? 'bg-[#1a2b49] text-white' : 'text-[#64748b] hover:bg-slate-50'}`}>Stalls</button><button onClick={() => { setSelected(null); setPendingFiles([]); setMarkerImageFile(null); setTab('hours'); }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'hours' ? 'bg-[#1a2b49] text-white' : 'text-[#64748b] hover:bg-slate-50'}`}>Market hours</button></div>
      <div className="max-h-[68vh] overflow-y-auto p-6">{tab === 'hours' ? <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-semibold text-[#475569]">Page title<input className={fieldClass} value={settings.title} onChange={(e) => setSettings({ ...settings, title: e.target.value })} /></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Location<input className={fieldClass} value={settings.location} onChange={(e) => setSettings({ ...settings, location: e.target.value })} /></label></div><label className="block space-y-1 text-xs font-semibold text-[#475569]">Short description<textarea rows="2" className={fieldClass} value={settings.description} onChange={(e) => setSettings({ ...settings, description: e.target.value })} /></label><div className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-semibold text-[#0f172a]">Opening schedule</h3><button onClick={() => setDays([...days, { event_date: '', opens_at: '11:00', closes_at: '18:00' }])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1a2b49] hover:bg-slate-50">Add day</button></div>{days.map((day, i) => <div className="grid items-end gap-2 rounded-lg bg-[#f8fafb] p-3 sm:grid-cols-[1.3fr_1fr_1fr_auto]" key={i}><label className="space-y-1 text-[11px] font-semibold text-[#64748b]">Date<input type="date" className={fieldClass} value={day.event_date} onChange={(e) => setDays(days.map((d, n) => n === i ? { ...d, event_date: e.target.value } : d))} /></label><label className="space-y-1 text-[11px] font-semibold text-[#64748b]">Opens<input type="time" className={fieldClass} value={day.opens_at} onChange={(e) => setDays(days.map((d, n) => n === i ? { ...d, opens_at: e.target.value } : d))} /></label><label className="space-y-1 text-[11px] font-semibold text-[#64748b]">Closes<input type="time" className={fieldClass} value={day.closes_at} onChange={(e) => setDays(days.map((d, n) => n === i ? { ...d, closes_at: e.target.value } : d))} /></label><button onClick={() => setDays(days.filter((_, n) => n !== i))} className="mb-1 rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label="Remove day"><Trash2 size={17}/></button></div>)}</div><button disabled={busy} onClick={saveMarket} className={sharedAction}><Save size={15}/>Save market hours</button></div> : selected ? <div className="space-y-4"><button onClick={() => { setSelected(null); setPendingFiles([]); setMarkerImageFile(null); }} className="text-sm font-medium text-[#2383c9]">← Back to stalls</button><h3 className="text-base font-bold text-[#0f172a]">{selected.id ? 'Edit stall' : 'Add stall'}</h3><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-semibold text-[#475569]">Name<input className={fieldClass} value={selected.name} onChange={(e) => setSelected({ ...selected, name: e.target.value })} /></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Optional shop marker image <span className="font-normal text-[#64748b]">(replaces the numbered color box)</span><div className="mt-2 flex items-center gap-3">{(markerImagePreview || selected.marker_image_url) && <><img src={markerImagePreview || selected.marker_image_url} alt="Shop marker preview" className="h-12 w-12 rounded-lg border border-slate-200 object-cover"/><button type="button" onClick={() => { setSelected({ ...selected, marker_image_url: "" }); setMarkerImageFile(null); }} className="rounded-lg p-2 text-red-500 hover:bg-red-50">Remove</button></>}<input type="file" accept="image/*" onChange={(e) => setMarkerImageFile(e.target.files?.[0] || null)} className="block w-full text-xs text-[#64748b] file:mr-3 file:rounded-lg file:border-0 file:bg-[#e4f2fe] file:px-3 file:py-2 file:font-semibold file:text-[#2383c9]"/></div></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Category<select className={fieldClass} value={selected.category} onChange={(e) => setSelected({ ...selected, category: e.target.value })}>{categories.slice(1).map((c) => <option value={c.id} key={c.id}>{c.label}</option>)}</select></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Opens (blank follows market hours)<input type="time" className={fieldClass} value={selected.opens_at || ''} onChange={(e) => setSelected({ ...selected, opens_at: e.target.value })} /></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Closes (blank follows market hours)<input type="time" className={fieldClass} value={selected.closes_at || ''} onChange={(e) => setSelected({ ...selected, closes_at: e.target.value })} /></label></div><label className="block space-y-1 text-xs font-semibold text-[#475569]">Short hook<input className={fieldClass} value={selected.hook} onChange={(e) => setSelected({ ...selected, hook: e.target.value })} /></label><label className="block space-y-1 text-xs font-semibold text-[#475569]">What can visitors find here?<textarea rows="3" className={fieldClass} value={selected.description} onChange={(e) => setSelected({ ...selected, description: e.target.value })} /></label><label className="block space-y-1 text-xs font-semibold text-[#475569]">Menu and prices, one per line · e.g. Waffle = 3.00<textarea rows="3" className={fieldClass} value={selected.pricesText ?? ''} onChange={(e) => setSelected({ ...selected, pricesText: e.target.value })} /></label><div><p className="text-xs font-semibold text-[#475569]">Stall and menu photos <span className="font-normal text-[#64748b]">(up to 5)</span></p><div className="mt-2 flex flex-wrap gap-2">{selectedImageUrls.map((url, index) => <div className="relative" key={`${url}-${index}`}><img src={url} alt={`Stall photo ${index + 1}`} className="h-20 w-20 rounded-lg border border-slate-200 object-cover"/><button type="button" onClick={() => removeImage(index)} className="absolute -right-1.5 -top-1.5 rounded-full bg-[#1a2b49] px-1.5 py-0.5 text-xs text-white" aria-label="Remove photo">×</button></div>)}{pendingFiles.map((file, index) => <div className="relative" key={`${file.name}-${index}`}><img src={previewUrls[index]} alt={file.name} className="h-20 w-20 rounded-lg border border-slate-200 object-cover"/><button type="button" onClick={() => setPendingFiles(pendingFiles.filter((_, i) => i !== index))} className="absolute -right-1.5 -top-1.5 rounded-full bg-[#1a2b49] px-1.5 py-0.5 text-xs text-white" aria-label="Remove photo">×</button></div>)}{selectedImageUrls.length + pendingFiles.length < 5 && <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-[#f8fafb] text-xs text-[#64748b] hover:border-[#2383c9]"><Plus size={18}/>Add photo<input type="file" accept="image/*" multiple className="hidden" onChange={(event) => { const files = Array.from(event.target.files || []); const available = 5 - selectedImageUrls.length - pendingFiles.length; setPendingFiles([...pendingFiles, ...files.slice(0, available)]); event.target.value = ''; }} /></label>}</div></div><button disabled={busy} onClick={saveStall} className={sharedAction}><Save size={15}/>Save stall</button></div> : <><div className="flex items-center justify-between gap-3"><p className="text-sm text-[#64748b]">Manage the stalls and their map positions.</p><button onClick={() => { setSelected({ ...emptyStall }); setPendingFiles([]); setMarkerImageFile(null); }} className={sharedAction}><Plus size={15}/>Add stall</button></div><div className="mt-4 space-y-2">{stalls.map((stall) => <div key={stall.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3"><span className="h-3 w-3 rounded-sm" style={{ background: colors[stall.category] }}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#0f172a]">{stall.name}</p><p className="truncate text-xs text-[#64748b]">{stall.category} · {stall.hook}</p></div><button onClick={() => { setMarkerImageFile(null); setSelected({ ...stall, pricesText: (stall.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') }); setPendingFiles([]); }} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" aria-label={`Edit ${stall.name}`}><Pencil size={16}/></button><button onClick={() => setConfirmDelete(stall)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label={`Delete ${stall.name}`}><Trash2 size={16}/></button></div>)}</div><p className="mt-4 rounded-lg bg-[#f8fafb] p-3 text-xs text-[#64748b]">To move a stall, select its number on the map and click the new position.</p></>}</div>
    </div></Modal>
    <ConfirmModal open={Boolean(confirmDelete)} title="Delete stall?" message={`This will permanently remove ${confirmDelete?.name || 'this stall'} from the market.`} onCancel={() => setConfirmDelete(null)} onConfirm={deleteStall}/>
  </>;
}

export default function EventsPage() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'super_admin';
  const [market, setMarket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [editingStallId, setEditingStallId] = useState(null);
  const [confirmStallDelete, setConfirmStallDelete] = useState(null);
  const [openNow, setOpenNow] = useState(false);
  const [now, setNow] = useState(Date.now());
  const refresh = useCallback(async () => { try { const { data } = await api.get('/christmas-market'); setMarket(data); } catch (error) { toast.error(error.response?.data?.message || 'Could not load the Christmas market'); } finally { setLoading(false); } }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const activeDay = market?.days.find((day) => now >= localDateTime(day.event_date, day.opens_at) && now < localDateTime(day.event_date, day.closes_at));
  const normalizedCategory = (value) => String(value || 'other').toLowerCase();
  const deleteSelectedStall = async () => {
    if (!confirmStallDelete) return;
    try {
      await api.delete(`/christmas-market/stalls/${confirmStallDelete.id}`);
      setMarket((old) => ({ ...old, stalls: old.stalls.filter((stall) => stall.id !== confirmStallDelete.id) }));
      setSelected(null);
      setConfirmStallDelete(null);
      toast.success('Stall deleted');
    } catch (error) { toast.error(error.response?.data?.message || 'Could not delete stall'); }
  };
  const stalls = useMemo(() => market?.stalls.filter((stall) => {
    if (filter !== 'all' && normalizedCategory(stall.category) !== filter) return false;
    if (openNow && (!activeDay || now < localDateTime(activeDay.event_date, stall.opens_at || activeDay.opens_at) || now >= localDateTime(activeDay.event_date, stall.closes_at || activeDay.closes_at))) return false;
    const search = query.trim().toLowerCase();
    return !search || `${stall.name} ${stall.hook} ${stall.description} ${stall.category}`.toLowerCase().includes(search);
  }) || [], [market, filter, openNow, activeDay, now, query]);
  if (loading) return <div className="mx-auto max-w-6xl animate-pulse space-y-5"><div className="h-44 rounded-[1.7rem] bg-slate-200" /><div className="h-80 rounded-[1.7rem] bg-slate-200" /></div>;
  if (!market) return <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8 text-center text-[#708075]">The market information is not available right now. Please try again later.</div>;
  const nextDay = market.days.filter((day) => localDateTime(day.event_date, day.opens_at) > now).sort((a, b) => localDateTime(a.event_date, a.opens_at) - localDateTime(b.event_date, b.opens_at))[0];
  const currentLabel = activeDay ? 'Market is open' : nextDay ? 'Next opening' : 'Market schedule';
  return <div className="mx-auto max-w-7xl space-y-6 pb-12 font-sans animate-fade-in">
    <div className="flex items-center gap-2 text-xs font-medium text-[#64748b]"><span>Events</span><ChevronRight size={14} /><span>Weihnachtsmarkt</span></div>
    <section className="relative mb-5 overflow-hidden rounded-lg bg-[#1a2b49] px-5 py-6 text-white shadow-xs sm:px-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-36 h-80 w-80 rounded-full border border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-20 h-64 w-64 rounded-full border border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute right-12 -top-8 h-44 w-44 rounded-full border border-white/10" />
      <div className="relative z-10">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-100">Events · {market.settings.location}</p><h1 className="mt-2 text-[30px] font-semibold leading-[37.5px] tracking-tight">{market.settings.title}</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-blue-100">{market.settings.description}</p></div><div className="flex items-start gap-3"><Countdown days={market.days}/>{isAdmin && <button onClick={() => setAdminOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"><Pencil size={15}/>Manage market</button>}</div></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-white/20 bg-white/10 p-4"><p className="text-xs font-medium text-blue-100">{currentLabel}</p>{activeDay ? <><p className="mt-1 text-lg font-semibold">Today, until {timeText(activeDay.closes_at)}</p><p className="mt-1 text-sm text-blue-100">{timeText(activeDay.opens_at)} – {timeText(activeDay.closes_at)}</p></> : nextDay ? <><p className="mt-1 text-lg font-semibold">{formatDay(nextDay.event_date)}</p><p className="mt-1 text-sm text-blue-100">{timeText(nextDay.opens_at)} – {timeText(nextDay.closes_at)}</p></> : <><p className="mt-1 text-lg font-semibold">Dates and hours</p><p className="mt-1 text-sm text-blue-100">This year’s opening days and times are listed on the schedule beside this card.</p></>}</div><div className="rounded-lg border border-white/20 bg-white/10 p-4"><p className="text-xs font-medium text-blue-100">Market schedule</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{market.days.map((day) => <span key={day.id} className="text-sm"><b>{new Date(`${dateKey(day.event_date)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</b> · {timeText(day.opens_at)}–{timeText(day.closes_at)}</span>)}</div></div></div>
      </div>
    </section>
    <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_.75fr]"><section className="min-w-0"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-[#0f172a]">Find your way around</h2><p className="text-sm text-[#64748b]">Tap a stall for the menu, details and opening times.</p></div><span className="rounded-full bg-[#e4f2fe] px-3 py-1.5 text-xs font-medium text-[#2383c9]">{market.stalls.length} stalls</span></div><MarketMap stalls={market.stalls} selected={selected} onSelect={(stall) => { const hours = stallHours(stall, activeDay); const isOpen = activeDay && now >= localDateTime(activeDay.event_date, hours.opens_at) && now < localDateTime(activeDay.event_date, hours.closes_at); setSelected({ ...stall, market_opens_at: hours.opens_at, market_closes_at: hours.closes_at, is_open: Boolean(isOpen) }); }} editable={isAdmin} onPosition={async (id, x, y) => { try { const stall = market.stalls.find((item) => item.id === id); const { data } = await api.put(`/christmas-market/stalls/${id}`, { ...stall, map_x: x, map_y: y }); setMarket((old) => ({ ...old, stalls: old.stalls.map((item) => item.id === id ? data : item) })); toast.success(`${stall.name} moved on the map`); } catch (e) { toast.error(e.response?.data?.message || 'Could not update stall position'); } }} /></section>
      <section className="min-w-0"><div className="mb-3 flex items-end justify-between gap-2"><div><h2 className="text-lg font-bold text-[#0f172a]">All stalls</h2><p className="text-sm text-[#64748b]">Compare menus and find your favourites.</p></div><span className="text-xs text-[#64748b]">{stalls.length} shown</span></div><div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"><Search size={16} className="shrink-0 text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search stalls or food" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"/><button onClick={() => setOpenNow((value) => !value)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${openNow ? 'bg-[#1a2b49] text-white' : 'bg-[#f8fafb] text-[#64748b]'}`}>{openNow ? 'Open now · On' : 'Open now'}</button></div><div className="mb-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{categories.map(({ id, label }) => <button key={id} onClick={() => setFilter(id)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition ${filter === id ? 'bg-[#1a2b49] text-white' : 'border border-slate-200 bg-white text-[#64748b] hover:bg-slate-50'}`}>{label}</button>)}</div><div className="space-y-2">{stalls.length ? stalls.map((stall) => { const hours = stallHours(stall, activeDay); const isOpen = activeDay && now >= localDateTime(activeDay.event_date, hours.opens_at) && now < localDateTime(activeDay.event_date, hours.closes_at); return <button key={stall.id} onClick={() => setSelected({ ...stall, market_opens_at: hours.opens_at, market_closes_at: hours.closes_at, is_open: Boolean(isOpen) })} className="group flex w-full items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-[#2383c9]/40 hover:shadow-sm"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-xs font-bold ${stall.marker_image_url ? 'bg-white text-[#1a2b49]' : 'text-[#1a2b49]'}`} style={!stall.marker_image_url ? { backgroundColor: `${colors[normalizedCategory(stall.category)]}12` } : undefined}>{stall.marker_image_url ? <img src={stall.marker_image_url} alt="" className="h-full w-full rounded-lg object-cover" /> : String(stall.name || "?").trim().slice(0,1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[#0f172a]">{stall.name}</span><span className="mt-0.5 block truncate text-sm text-[#64748b]">{stall.hook}</span><span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#64748b]"><Clock3 size={11}/>{timeText(stall.opens_at || activeDay?.opens_at)}–{timeText(stall.closes_at || activeDay?.closes_at)}{stall.images?.length > 0 && <span className="ml-2">· Menu photos</span>}</span></span><span className="flex shrink-0 flex-col items-end gap-1"><span className="inline-flex items-center gap-1"><RatingStars value={stall.average_rating} size={12}/><span className="text-[10px] font-medium text-[#64748b]">{stall.rating_count ? Number(stall.average_rating).toFixed(1) : '—'}</span></span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${isOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{isOpen ? 'Open' : 'Closed'}</span></span></button>; }) : <div className="rounded-lg border border-slate-200 bg-white px-4 py-9 text-center text-sm text-[#64748b]">No stalls match this filter.</div>}</div></section></div>
    {selected && <StallModal stall={selected} canManage={isAdmin} onClose={() => setSelected(null)} onRated={(id, summary) => { setMarket((old) => ({ ...old, stalls: old.stalls.map((item) => item.id === id ? { ...item, ...summary } : item) })); setSelected((old) => old?.id === id ? { ...old, ...summary } : old); }} onEdit={() => { setEditingStallId(selected.id); setSelected(null); setAdminOpen(true); }} onDelete={() => setConfirmStallDelete(selected)} />}
    {adminOpen && isAdmin && <AdminModal market={market} initialStallId={editingStallId} onClose={() => { setAdminOpen(false); setEditingStallId(null); }} onStallsChanged={(change) => setMarket((old) => ({ ...old, stalls: change.type === 'delete' ? old.stalls.filter((stall) => stall.id !== change.id) : old.stalls.some((stall) => stall.id === change.stall.id) ? old.stalls.map((stall) => stall.id === change.stall.id ? change.stall : stall) : [...old.stalls, change.stall] }))} onSaved={(data) => { setMarket(data); setAdminOpen(false); setEditingStallId(null); }} />}
    <ConfirmModal open={Boolean(confirmStallDelete)} title="Delete stall?" message={`Delete ${confirmStallDelete?.name || 'this stall'} from the market?`} onCancel={() => setConfirmStallDelete(null)} onConfirm={deleteSelectedStall}/>
  </div>;
}

