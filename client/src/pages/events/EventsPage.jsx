import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  { id: 'clothes', label: 'Clothes' },
  { id: 'gifts', label: 'Gifts' },
  { id: 'jewellery', label: 'Jewellery' },
  { id: 'decorations', label: 'Decorations' },
  { id: 'arts', label: 'Arts' },
  { id: 'other', label: 'Other' },
];
const colors = { food: '#2383c9', drinks: '#f97316', clothes: '#1a2b49', gifts: '#a855f7', jewellery: '#be185d', decorations: '#0f766e', arts: '#7c3aed', other: '#64748b' };
const categoryIds = categories.filter(({ id }) => id !== 'all').map(({ id }) => id);
const categoryList = (value) => [...new Set((Array.isArray(value) ? value : String(value || 'other').split(',')).map((item) => String(item).trim().toLowerCase()).filter((item) => categoryIds.includes(item)))];
const categoryColor = (value) => colors[categoryList(value)[0]] || colors.other;
const categoryLabel = (value) => categoryList(value).map((id) => categories.find((item) => item.id === id)?.label || id).join(', ');
const dateKey = (value) => String(value || '').slice(0, 10);
const timeText = (value) => value ? String(value).slice(0, 5) : '—';
const localDateTime = (date, time) => {
  const [year, month, day] = dateKey(date).split('-').map(Number);
  const [hour, minute] = timeText(time).split(':').map(Number);
  return new Date(year, month - 1, day, hour || 0, minute || 0).getTime();
};
const stallHours = (stall, day) => ({ opens_at: stall.opens_at || day?.opens_at, closes_at: stall.closes_at || day?.closes_at });
const formatDay = (value) => new Date(`${dateKey(value)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const emptyStall = { name: '', category: ['food'], hook: '', marker_image_url: '', description: '', opens_at: '', closes_at: '', prices: [], images: [], map_x: 50, map_y: 48, map_custom: false, map_slot: null };
const fieldClass = 'w-full rounded-lg border border-slate-200 bg-[#f8fafb] px-3.5 py-2.5 text-sm text-[#0f172a] outline-none focus:border-[#2383c9]';
const stallSaveError = (error) => {
  const status = error.response?.status;
  if (status === 401) return 'Your sign-in session has expired. Sign in again, then save the stall.';
  if (status === 403) return 'Your account no longer has permission to manage market stalls.';
  return error.response?.data?.message || 'Could not save stall';
};
const mapLocationPicker = (selected, setSelected) => <div className="space-y-2 sm:col-span-2"><div><p className="text-xs font-semibold text-[#475569]">Location on the market map</p><p className="text-[11px] text-[#64748b]">Click the point where this shop should appear.</p></div><button type="button" aria-label="Choose the shop location on the map" onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); setSelected({ ...selected, map_x: Math.round(((event.clientX - rect.left) / rect.width) * 100), map_y: Math.round(((event.clientY - rect.top) / rect.height) * 100), map_custom: true }); }} className="relative block h-36 w-full overflow-hidden rounded-lg border border-slate-200 bg-[#f8fafb] text-left"><span className="absolute inset-x-[25%] top-[12%] rounded-md border border-[#d6e0d8] bg-white px-2 py-1 text-center text-[10px] font-semibold text-[#425e4c]">Schloss (Castle)</span><span className="absolute bottom-[22%] left-[5%] right-[5%] border-t border-dashed border-[#a7b8aa]"/><span className="absolute bottom-[5%] left-1/2 -translate-x-1/2 text-[9px] tracking-[.2em] text-[#8d9e91]">ROAD</span>{selected.map_custom && <span className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#f97316] shadow" style={{ left: `${selected.map_x}%`, top: `${selected.map_y}%` }}/>}</button>{selected.map_custom && <p className="text-[11px] text-[#64748b]">Selected location: {selected.map_x}%, {selected.map_y}%</p>}</div>;

function starterShop(number) {
  const base = { id: `map-shop-number-${number}`, mapShop: true, map_slot: number, images: [], opens_at: null, closes_at: null, average_rating: [1, 4].includes(number) ? 5 : 0, rating_count: 0, user_rating: null };
  if (number === 1) return { ...base, name: 'Shop 1 · Getränke', category: 'drinks', hook: 'Warm drinks, soft drinks and cup deposit', description: 'Drinks menu from the market board.', prices: [
    { name: 'Glühwein 0,2 l', price: '4,00 €' },
    { name: 'Glühwein mit Amaretto oder Rum', price: '5,00 €' },
    { name: 'Kinderpunsch 0,2 l', price: '4,00 €' },
    { name: 'Kinderpunsch mit Amaretto oder Rum', price: '5,00 €' },
    { name: 'Cola, Fanta, Sprite oder Wasser 0,2 l', price: '2,00 €' },
    { name: 'Becherpfand', price: '3,00 €' },
  ] };
  if (number === 20) return { ...base, name: 'Shop 20 · Crêpes', category: 'food', hook: 'Sweet and savoury crêpes', description: 'Crêpes menu from the market board.', prices: [
    { name: 'Zimt & Zucker', price: '2,00 €' },
    { name: 'Apfelmus', price: '3,00 €' },
    { name: 'Nutella', price: '4,00 €' },
    { name: 'Schinken & Käse', price: '5,00 €' },
  ] };
  return { ...base, name: `Shop ${number}`, category: ['food', 'drinks', 'clothes', 'other'][(number - 1) % 4], hook: 'Add this shop’s menu and prices', description: 'Update this starter shop with its name, description, menu, prices, opening times and photos in Manage market.', prices: [{ name: 'Shop item', price: 'Update price' }] };
}

function starterSpeiseShop() {
  return { id: 'map-shop-speise', mapShop: true, name: 'Speise', category: 'food', hook: 'Sausages and soup from the Speisen menu', description: 'Menu from the Speisen board.', images: [], opens_at: null, closes_at: null, average_rating: 0, rating_count: 0, user_rating: null, prices: [
    { name: 'Bratwurst im Brötchen', price: '4,00 €' },
    { name: 'Vegane Bratwurst im Brötchen', price: '4,00 €' },
    { name: 'Rindsbratwurst im Brötchen', price: '4,00 €' },
    { name: 'Lunder Erbsensuppe', price: '5,00 €' },
    { name: 'Vegane Erbsensuppe', price: '4,00 €' },
  ] };
}

const specialShopNames = new Set(['speise', 'wurst', 'burger', 'olive tree restaurant', 'leuchtfeuer-kitchen', 'technisches hilfswerk', 'dining hall']);
const compareStallNames = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' });
function getNumberedShopSlots(stalls = []) {
  // Legacy stalls may not have a persisted slot yet. Assign those slots using
  // immutable record identity so editing a name never moves a shop to another box.
  const ordered = [...stalls].sort((a, b) =>
    String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id)),
  );
  const regular = ordered.filter((stall) => !specialShopNames.has(String(stall.name || '').trim().toLowerCase()) && !stall.map_custom);
  const slots = Array.from({ length: 20 }, (_, index) => starterShop(index + 1));
  regular.filter((stall) => Number(stall.map_slot) >= 1 && Number(stall.map_slot) <= 20).forEach((stall) => {
    const index = Number(stall.map_slot) - 1;
    if (slots[index].mapShop) slots[index] = { ...stall, map_slot: index + 1 };
  });
  regular.filter((stall) => !(Number(stall.map_slot) >= 1 && Number(stall.map_slot) <= 20)).forEach((stall) => {
    const index = slots.findIndex((shop) => shop.mapShop);
    if (index >= 0) slots[index] = { ...stall, map_slot: index + 1 };
  });
  return slots;
}

function SnowCanvas({ count = 70, color = '255,255,255', alpha = 1 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let raf;
    let flakes = [];
    const makeFlake = () => ({ x: Math.random() * width, y: Math.random() * height, r: Math.random() * 2 + 0.6, speed: Math.random() * 0.65 + 0.25, drift: Math.random() * Math.PI * 2, opacity: Math.random() * 0.45 + 0.2 });
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = Array.from({ length: count }, makeFlake);
    };
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      flakes.forEach((flake) => {
        flake.drift += 0.01;
        flake.y += flake.speed;
        flake.x += Math.sin(flake.drift) * 0.3;
        if (flake.y > height + 4) { flake.y = -4; flake.x = Math.random() * width; }
        ctx.beginPath();
        ctx.fillStyle = `rgba(${color},${flake.opacity * alpha})`;
        ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fill();
      });
      raf = requestAnimationFrame(draw);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    draw();
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [count, color, alpha]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}

function ChristmasLights({ count = 16, height = 36 }) {
  const palette = ['#e8b93f', '#f97316', '#94a3b8'];
  const yAt = (t) => 3 * ((1 - t) ** 2 + t ** 2) + 30 * t * (1 - t);
  return <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[5]" style={{ height }}>
    <style>{`@keyframes christmasBulbTwinkle { 0%,100% { opacity:.95; transform:scale(1); } 50% { opacity:.45; transform:scale(.85); } } @media (prefers-reduced-motion:reduce) { .christmas-bulb { animation:none !important; } }`}</style>
    <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none"><path d="M0 3 Q50 27 100 3" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" /></svg>
    {Array.from({ length: count }, (_, index) => { const t = (index + 0.5) / count; const color = palette[index % palette.length]; return <span key={index} className="christmas-bulb absolute block h-2.5 w-2 rounded-full" style={{ left: `${t * 100}%`, top: yAt(t), marginLeft: -4, background: color, boxShadow: `0 0 10px 3px ${color}88`, animation: `christmasBulbTwinkle ${1.8 + (index % 5) * 0.4}s ease-in-out ${(index % 7) * 0.25}s infinite` }} />; })}
  </div>;
}

function MapEvergreens() {
  const trees = [[2, 5, 8], [7, 12, 9], [94, 7, 8], [98, 15, 9], [2, 87, 8], [97, 91, 9]];
  return <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-[1] h-full w-full opacity-35">
    {trees.map(([x, y, size], index) => <g key={index} transform={`translate(${x} ${y})`} fill="#52735b"><path d={`M0 ${-size} L${size * 0.42} ${-size * 0.28} L${size * 0.2} ${-size * 0.28} L${size * 0.5} ${size * 0.2} L${size * 0.16} ${size * 0.2} L${size * 0.16} ${size * 0.62} L${-size * 0.16} ${size * 0.62} L${-size * 0.16} ${size * 0.2} L${-size * 0.5} ${size * 0.2} L${-size * 0.2} ${-size * 0.28} L${-size * 0.42} ${-size * 0.28} Z`} /></g>)}
  </svg>;
}

function ChristmasTrees() {
  return <svg aria-hidden="true" viewBox="0 0 180 120" preserveAspectRatio="xMinYMax meet" className="pointer-events-none absolute bottom-0 left-0 z-[1] h-[66px] w-[100px] opacity-40 sm:h-[92px] sm:w-[140px]">
    <g fill="#5a76b3">
      <path d="M37 8 18 39h11L10 63h16L0 88h31v25h12V88h31L55 63h16L52 39h11Z" />
      <path d="m112 31-15 24h9L91 75h13L87 96h24v17h10V96h24l-17-21h13l-15-20h9l-15-24Z" />
    </g>
  </svg>;
}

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

function MarketMap({ stalls, selected, onSelect, editable }) {
  const orderedStalls = [...stalls].sort(compareStallNames);
  const specialShop = (name) => orderedStalls.find((stall) => stall.name.trim().toLowerCase() === name);
  const speise = specialShop('speise') || starterSpeiseShop();
  const savedOliveTree = specialShop('olive tree restaurant') || specialShop('burger');
  const oliveTree = savedOliveTree
    ? { ...savedOliveTree, name: 'Olive Tree Restaurant' }
    : { ...starterSpeiseShop(), id: 'map-shop-olive-tree', mapShop: false, localOnly: true, name: 'Olive Tree Restaurant', hook: 'Restaurant food and drinks', description: 'Menu and details for Olive Tree Restaurant.', prices: [{ name: 'Menu item', price: 'Ask at stall' }] };
  const savedLeuchtfeuer = specialShop('leuchtfeuer-kitchen') || specialShop('wurst');
  const leuchtfeuer = savedLeuchtfeuer
    ? { ...savedLeuchtfeuer, name: 'Leuchtfeuer-Kitchen' }
    : { ...starterSpeiseShop(), id: 'map-shop-leuchtfeuer', mapShop: false, localOnly: true, name: 'Leuchtfeuer-Kitchen', hook: 'Kitchen food and drinks', description: 'Menu and details for Leuchtfeuer-Kitchen.', prices: [{ name: 'Menu item', price: 'Ask at stall' }] };
  const diningHall = specialShop('dining hall');
  const mapPlacedStalls = orderedStalls.filter((stall) => stall.map_custom && stall.map_x != null && stall.map_y != null);
  const shopStalls = getNumberedShopSlots(orderedStalls);
  const fixedShop = (stall, label, className) => <button key={stall.id} type="button" title={stall.name} onClick={() => onSelect(stall)} style={{ color: '#334155', backgroundColor: 'rgba(255,255,255,.94)' }} className={`absolute z-10 flex items-center justify-center rounded-md border-2 border-white font-bold shadow-sm transition hover:z-20 hover:scale-105 ${selected?.id === stall.id ? 'ring-2 ring-[#1a2b49] ring-offset-2' : ''} ${className}`}>{label}</button>;
  const rowTiles = (items, startNumber, position) => Array.from({ length: 10 }, (_, index) => {
    const stall = items[index];
    const style = { ...position(index), width: '5.4%', height: '8%' };
    if (stall) return <button key={stall.id} type="button" title={`${startNumber + index} · ${stall.name}`} onClick={() => onSelect(stall)} className={`absolute z-10 flex items-center justify-center rounded-md border-2 border-white font-bold text-white shadow-sm transition hover:z-20 hover:scale-110 ${selected?.id === stall.id ? 'ring-2 ring-[#1a2b49] ring-offset-2' : ''}`} style={{ ...style, backgroundColor: stall.marker_image_url ? '#ffffff' : categoryColor(stall.category) }}><span className="text-[10px] sm:text-xs">{startNumber + index}</span></button>;
    return null;
  });
  return <div className="overflow-hidden rounded-lg border border-slate-200/70 bg-white p-3 shadow-xs sm:p-5">
    <p className="mb-2 px-1 text-[11px] text-[#64748b] md:hidden">Swipe sideways to see the full market map.</p>
    <div className="overflow-x-auto overscroll-x-contain rounded-lg">
    <div className="relative isolate aspect-[1.3/1] min-w-[620px] overflow-hidden rounded-lg border border-slate-200/70 bg-[#f8fafb] md:min-w-0">
      <MapEvergreens />
      <SnowCanvas count={36} color="126,145,132" alpha={0.38} />
      <div className="absolute inset-x-0 top-0 z-[2] h-8">
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 100 32" preserveAspectRatio="none"><path d="M0 2 Q50 22 100 2" fill="none" stroke="rgba(66,94,76,.32)" strokeWidth="1" vectorEffect="non-scaling-stroke" /></svg>
        {Array.from({ length: 12 }, (_, index) => <span key={index} className="absolute top-2 h-1.5 w-1.5 rounded-full" style={{ left: `${(index + 0.5) * (100 / 12)}%`, background: ['#e8b93f', '#f97316', '#94a3b8'][index % 3], boxShadow: `0 0 5px 1px ${['#e8b93f', '#f97316', '#94a3b8'][index % 3]}66` }} />)}
      </div>
      <div className="absolute inset-x-[27%] top-[7%] z-[2] flex h-[9%] items-center justify-center rounded-xl border-2 border-[#d6e0d8] bg-white/90 text-xs font-bold tracking-[.15em] text-[#425e4c] sm:text-sm">Schloss (Castle)</div>
      <div className="absolute bottom-[22%] left-[5%] right-[5%] z-[2] border-t-2 border-dashed border-[#a7b8aa]" />
      <div className="absolute bottom-[17%] left-1/2 -translate-x-1/2 rounded-full bg-[#fffefa] px-3 text-[10px] font-semibold tracking-[.2em] text-[#738879] sm:text-xs">ENTRANCE</div>
      <div className="absolute bottom-[5%] left-1/2 -translate-x-1/2 text-[10px] tracking-[.2em] text-[#8d9e91] sm:text-xs">ROAD</div>
      <div className="absolute left-[1.5%] top-[24%] z-[2] flex h-[52%] w-[10%] items-center justify-center rounded-xl border-2 border-[#d6e0d8] bg-white/80 px-1 text-center text-[8px] font-semibold text-[#718476] sm:text-[10px]">Dining Hall</div>
      <div className="absolute left-[15%] top-[18%] z-[2] flex h-[8%] w-[12%] items-center justify-center rounded-lg border border-slate-200 bg-white px-1 text-center text-[8px] font-semibold leading-tight text-[#334155] shadow-sm sm:text-[10px]">Technisches<br/>Hilfswerk</div>
      {rowTiles(shopStalls.slice(0, 10), 1, (index) => ({ left: `${29 + index * 6.45}%`, top: '18%' }))}
      {rowTiles(shopStalls.slice(10, 20), 11, (index) => ({ left: `${29 + (9 - index) * 6.45}%`, top: '59%' }))}
      {mapPlacedStalls.map((stall) => <button key={stall.id} type="button" title={stall.name} onClick={() => onSelect(stall)} className="absolute z-20 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg border-2 border-white text-xs font-bold text-white shadow-md transition hover:scale-110 sm:h-10 sm:w-10" style={{ left: `${stall.map_x}%`, top: `${stall.map_y}%`, backgroundColor: categoryColor(stall.category) }}>{String(stall.name || '?').trim().slice(0, 1).toUpperCase()}</button>)}
      {fixedShop(speise, 'Speise', 'left-[13%] top-[34%] h-[31%] w-[12%] rounded-xl border-2 border-[#d6e0d8] bg-white/90 p-2 text-xs text-[#425e4c] sm:text-sm')}
      {fixedShop(oliveTree, 'Olive Tree Restaurant', 'right-[2%] top-[28%] h-[13%] w-[12%] rounded-t-lg border-2 border-slate-200 bg-white px-1 text-center text-[8px] leading-tight text-[#334155] sm:text-[10px]')}
      {fixedShop(leuchtfeuer, 'Leuchtfeuer-Kitchen', 'right-[2%] top-[44%] h-[13%] w-[12%] rounded-b-lg border-2 border-slate-200 bg-white px-1 text-center text-[8px] leading-tight text-[#334155] sm:text-[10px]')}
      <style>{`@keyframes fireGlow { 0%,100% { box-shadow: 0 0 6px 1px rgba(249,115,22,.35); } 50% { box-shadow: 0 0 18px 6px rgba(249,115,22,.55); } } .fire-glow { animation: fireGlow 2.4s ease-in-out infinite; } @media (prefers-reduced-motion: reduce) { .fire-glow { animation: none; } }`}</style>
      <div className="fire-glow absolute left-1/2 top-3/7 z-[2] flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-dashed border-[#f97316] bg-white text-[9px] font-bold uppercase text-[#f97316] sm:h-14 sm:w-14 sm:text-[10px]">Fire</div>
    </div>
    </div>
    {editable && <p className="mt-3 text-xs text-[#64748b]">Map positions are fixed. Use Manage market to update shop names and details.</p>}
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs text-[#64748b] sm:text-sm">{categories.slice(1).map(({ id, label }) => <span key={id} className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[id] }} />{label}</span>)}<span className="ml-auto">Faded stalls are currently closed</span></div>
  </div>;
}

function StallModal({ stall, onClose, canManage = false, onEdit, onDelete, onRated }) {
  const [image, setImage] = useState(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  if (!stall) return null;
  const prices = Array.isArray(stall.prices) ? stall.prices : [];
  const featured = [1, 4].includes(Number(stall.map_slot));
  const displayRating = featured && !stall.rating_count ? 5 : Number(stall.average_rating || 0);
  const positionLabel = stall.map_slot
    ? `Shop ${stall.map_slot}`
    : stall.map_custom && stall.map_x != null && stall.map_y != null
      ? `Custom map position (${stall.map_x}%, ${stall.map_y}%)`
      : ['burger', 'olive tree restaurant'].includes(String(stall.name || '').trim().toLowerCase())
        ? 'Fixed position · Olive Tree Restaurant'
        : ['wurst', 'leuchtfeuer-kitchen'].includes(String(stall.name || '').trim().toLowerCase())
          ? 'Fixed position · Leuchtfeuer-Kitchen'
        : String(stall.name || '').trim().toLowerCase() === 'speise'
          ? 'Fixed position · Speise'
          : null;
  const submitRating = async (rating) => {
    if (stall.mapShop || stall.localOnly) return toast.error('Save this starter shop in Manage market before rating it');
    setRatingBusy(true);
    try {
      const removeRating = Number(stall.user_rating) === rating;
      const { data } = removeRating
        ? await api.delete(`/christmas-market/stalls/${stall.id}/rating`)
        : await api.put(`/christmas-market/stalls/${stall.id}/rating`, { rating });
      onRated?.(stall.id, data);
      toast.success(removeRating ? 'Your rating has been removed' : 'Your rating has been saved');
    } catch (error) { toast.error(error.response?.data?.message || 'Could not save your rating'); }
    finally { setRatingBusy(false); }
  };
  return <>{<Modal onClose={onClose} maxWidth="max-w-xl"><div className="p-6 font-sans sm:p-7"><div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4"><div><h2 className="text-xl font-bold text-[#0f172a]">{stall.name}</h2><p className="mt-1 text-sm text-[#64748b]">{stall.hook}{positionLabel && <span className="ml-2 font-semibold">· {positionLabel}</span>}</p></div><div className="flex items-start gap-1">{canManage && <><button onClick={onEdit} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" title="Edit stall" aria-label="Edit stall"><Pencil size={17}/></button><button onClick={onDelete} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete stall" aria-label="Delete stall"><Trash2 size={17}/></button></>}<button onClick={onClose} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" aria-label="Close"><X size={18} /></button></div></div><div className="mt-4 flex flex-wrap gap-4 text-xs text-[#64748b]"><span className="rounded-full bg-[#e4f2fe] px-2.5 py-1 font-semibold capitalize text-[#2383c9]">{categoryLabel(stall.category)}</span><span>{isStallOpen(stall) ? 'Open' : 'Closed'}</span><span>Open {timeText(stall.opens_at || stall.market_opens_at)} to {timeText(stall.closes_at || stall.market_closes_at)}</span></div><div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-[#f8fafb] px-3 py-2"><RatingStars value={displayRating} size={17}/><span className="text-sm font-semibold text-[#0f172a]">{stall.rating_count ? Number(stall.average_rating).toFixed(1) : featured ? '5.0' : 'No ratings'}</span>{stall.rating_count > 0 && <span className="text-xs text-[#64748b]">({stall.rating_count} {stall.rating_count === 1 ? 'rating' : 'ratings'})</span>}</div><p className="mt-4 text-sm leading-6 text-[#334155]">{stall.description || stall.hook || 'More details coming soon.'}</p>{stall.images?.length > 0 && <div className="mt-4 grid grid-cols-2 gap-3">{stall.images.map((url, index) => <button key={`${url}-${index}`} onClick={() => setImage(url)} className="overflow-hidden rounded-lg border border-slate-200"><img src={url} alt={`${stall.name} ${index + 1}`} className="h-32 w-full object-cover hover:opacity-90" /></button>)}</div>}{prices.length > 0 && <div className="mt-5"><h3 className="text-sm font-semibold text-[#0f172a]">Things you’ll find here</h3><div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">{prices.map((item, index) => <div className="flex justify-between gap-4 py-3 text-sm" key={`${item.name}-${index}`}><span className="text-[#334155]">{item.name}</span><span className="font-semibold text-[#0f172a]">{item.price}</span></div>)}</div></div>}<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="text-sm font-semibold text-[#0f172a]">Rate this stall</h3><p className="mt-1 text-xs text-[#64748b]">Your rating helps others find their favourites. You can update it later.</p><div className="mt-2 flex items-center gap-1" role="group" aria-label="Choose a rating from 1 to 5 stars">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" disabled={ratingBusy || stall.mapShop || stall.localOnly} onClick={() => submitRating(value)} className="rounded-md p-1 text-[#f97316] transition hover:bg-orange-50 disabled:opacity-50" aria-label={Number(stall.user_rating) === value ? `Remove your ${value} star rating` : `Rate ${value} out of 5 stars`}><Star size={23} className={Number(stall.user_rating) >= value ? 'fill-[#f97316]' : ''}/></button>)}<span className="ml-2 text-xs text-[#64748b]">{stall.user_rating ? `Your rating: ${stall.user_rating}/5` : 'Select 1–5 stars'}</span></div></div></div></Modal>}{image && ReactDOM.createPortal(<div className="fixed inset-0 z-[11000] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-black p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Full-screen stall image" onClick={() => setImage(null)}><button type="button" onClick={() => setImage(null)} className="absolute right-4 top-4 z-10 rounded-full bg-[#1a2b49] p-3 text-white shadow-lg hover:bg-[#263b60]" aria-label="Close full-screen image"><X size={22}/></button><img src={image} alt={`${stall.name} enlarged`} className="max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] object-contain sm:max-h-[calc(100dvh-4rem)] sm:max-w-[calc(100vw-4rem)]" onClick={(event) => event.stopPropagation()} /></div>, document.body)}</>;
}

function isStallOpen(stall) {
  return Boolean(stall.is_open);
}

function AdminModal({ market, onClose, onSaved, onStallsChanged, initialStallId, initialStallData }) {
  const [tab, setTab] = useState('stalls');
  const [days, setDays] = useState(market.days.map((day) => ({ ...day, event_date: dateKey(day.event_date), opens_at: timeText(day.opens_at), closes_at: timeText(day.closes_at) })));
  const [settings, setSettings] = useState({ ...market.settings, last_day: dateKey(market.settings.last_day) });
  const [stalls, setStalls] = useState(market.stalls.map((stall) => ({ ...stall, category: categoryList(stall.category), opens_at: stall.opens_at ? timeText(stall.opens_at) : '', closes_at: stall.closes_at ? timeText(stall.closes_at) : '', pricesText: (stall.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') })));
  const [selected, setSelected] = useState(() => {
    const stall = market.stalls.find((item) => item.id === initialStallId);
    const source = stall || initialStallData;
    return source ? { ...source, category: categoryList(source.category), id: stall?.id, mapShop: false, isEditingVirtual: !stall, pricesText: (source.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') } : null;
  });
  useEffect(() => {
    const stall = market.stalls.find((item) => item.id === initialStallId);
    const source = stall || initialStallData;
    if (!source) return;
    setTab('stalls');
    setSelected({ ...source, category: categoryList(source.category), id: stall?.id, mapShop: false, isEditingVirtual: !stall, pricesText: (source.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') });
  }, [initialStallId, initialStallData]);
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
    const payload = { ...selected, map_x: selected.map_x == null || selected.map_x === '' ? '' : Number(selected.map_x), map_y: selected.map_y == null || selected.map_y === '' ? '' : Number(selected.map_y), map_custom: Boolean(selected.map_custom), map_slot: selected.map_slot == null || selected.map_slot === '' ? '' : Number(selected.map_slot), prices: selected.pricesText.split('\n').filter(Boolean).map((line) => { const [name, ...price] = line.split('='); return { name: name.trim(), price: price.join('=').trim() || 'Ask at stall' }; }) };
    const body = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (['id', 'mapShop', 'localOnly', 'isEditingVirtual', 'pricesText', 'average_rating', 'rating_count', 'user_rating'].includes(key)) continue;
      body.append(key, ['prices', 'images'].includes(key) ? JSON.stringify(value || []) : value == null ? '' : String(value));
    }
    pendingFiles.forEach((file) => body.append('images', file));
    if (markerImageFile) body.append('marker_image', markerImageFile);
    setBusy(true);
    try { const { data } = selected.id ? await api.put(`/christmas-market/stalls/${selected.id}`, body) : await api.post('/christmas-market/stalls', body); const saved = { ...data, map_slot: data.map_slot ?? selected.map_slot ?? null, pricesText: payload.prices.map((p) => `${p.name} = ${p.price}`).join('\n') }; setStalls((old) => selected.id ? old.map((item) => item.id === data.id ? saved : item) : [...old, saved]); onStallsChanged?.({ type: 'upsert', stall: saved }); setSelected(null); setPendingFiles([]); setMarkerImageFile(null); toast.success('Stall saved'); }
    catch (e) { toast.error(stallSaveError(e)); }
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
      <div className="max-h-[68vh] overflow-y-auto p-6">{tab === 'hours' ? <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-semibold text-[#475569]">Page title<input className={fieldClass} value={settings.title} onChange={(e) => setSettings({ ...settings, title: e.target.value })} /></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Location<input className={fieldClass} value={settings.location} onChange={(e) => setSettings({ ...settings, location: e.target.value })} /></label></div><label className="block space-y-1 text-xs font-semibold text-[#475569]">Short description<textarea rows="2" className={fieldClass} value={settings.description} onChange={(e) => setSettings({ ...settings, description: e.target.value })} /></label><div className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-semibold text-[#0f172a]">Opening schedule</h3><button onClick={() => setDays([...days, { event_date: '', opens_at: '11:00', closes_at: '18:00' }])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1a2b49] hover:bg-slate-50">Add day</button></div>{days.map((day, i) => <div className="grid items-end gap-2 rounded-lg bg-[#f8fafb] p-3 sm:grid-cols-[1.3fr_1fr_1fr_auto]" key={i}><label className="space-y-1 text-[11px] font-semibold text-[#64748b]">Date<input type="date" className={fieldClass} value={day.event_date} onChange={(e) => setDays(days.map((d, n) => n === i ? { ...d, event_date: e.target.value } : d))} /></label><label className="space-y-1 text-[11px] font-semibold text-[#64748b]">Opens<input type="time" className={fieldClass} value={day.opens_at} onChange={(e) => setDays(days.map((d, n) => n === i ? { ...d, opens_at: e.target.value } : d))} /></label><label className="space-y-1 text-[11px] font-semibold text-[#64748b]">Closes<input type="time" className={fieldClass} value={day.closes_at} onChange={(e) => setDays(days.map((d, n) => n === i ? { ...d, closes_at: e.target.value } : d))} /></label><button onClick={() => setDays(days.filter((_, n) => n !== i))} className="mb-1 rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label="Remove day"><Trash2 size={17}/></button></div>)}</div><button disabled={busy} onClick={saveMarket} className={sharedAction}><Save size={15}/>Save market hours</button></div> : selected ? <div className="space-y-4"><button onClick={() => { setSelected(null); setPendingFiles([]); setMarkerImageFile(null); }} className="text-sm font-medium text-[#2383c9]">← Back to stalls</button><h3 className="text-base font-bold text-[#0f172a]">{selected.id || selected.isEditingVirtual ? 'Edit stall' : 'Add stall'}</h3><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-semibold text-[#475569]">Name<input className={fieldClass} value={selected.name} onChange={(e) => setSelected({ ...selected, name: e.target.value })} /></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Optional shop marker image <span className="font-normal text-[#64748b]">(replaces the numbered color box)</span><div className="mt-2 flex items-center gap-3">{(markerImagePreview || selected.marker_image_url) && <><img src={markerImagePreview || selected.marker_image_url} alt="Shop marker preview" className="h-12 w-12 rounded-lg border border-slate-200 object-cover"/><button type="button" onClick={() => { setSelected({ ...selected, marker_image_url: "" }); setMarkerImageFile(null); }} className="rounded-lg p-2 text-red-500 hover:bg-red-50">Remove</button></>}<input type="file" accept="image/*" onChange={(e) => setMarkerImageFile(e.target.files?.[0] || null)} className="block w-full text-xs text-[#64748b] file:mr-3 file:rounded-lg file:border-0 file:bg-[#e4f2fe] file:px-3 file:py-2 file:font-semibold file:text-[#2383c9]"/></div></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Categories <span className="font-normal text-[#64748b]">(select all that apply)</span><div className="mt-2 flex flex-wrap gap-2">{categories.slice(1).map((c) => { const selectedCategories = categoryList(selected.category); const active = selectedCategories.includes(c.id); return <button key={c.id} type="button" aria-pressed={active} onClick={() => { if (active && selectedCategories.length === 1) return; const next = active ? selectedCategories.filter((item) => item !== c.id) : [...selectedCategories, c.id]; setSelected({ ...selected, category: next }); }} className={`rounded-lg px-3 py-2 text-xs font-semibold ${active ? "bg-[#1a2b49] text-white" : "border border-slate-200 bg-white text-[#64748b]"}`}>{c.label}</button>; })}</div></label>{mapLocationPicker(selected, setSelected)}<label className="space-y-1 text-xs font-semibold text-[#475569]">Opens (blank follows market hours)<input type="time" className={fieldClass} value={selected.opens_at || ''} onChange={(e) => setSelected({ ...selected, opens_at: e.target.value })} /></label><label className="space-y-1 text-xs font-semibold text-[#475569]">Closes (blank follows market hours)<input type="time" className={fieldClass} value={selected.closes_at || ''} onChange={(e) => setSelected({ ...selected, closes_at: e.target.value })} /></label></div><label className="block space-y-1 text-xs font-semibold text-[#475569]">Short hook<input className={fieldClass} value={selected.hook} onChange={(e) => setSelected({ ...selected, hook: e.target.value })} /></label><label className="block space-y-1 text-xs font-semibold text-[#475569]">What can visitors find here?<textarea rows="3" className={fieldClass} value={selected.description} onChange={(e) => setSelected({ ...selected, description: e.target.value })} /></label><label className="block space-y-1 text-xs font-semibold text-[#475569]">Menu and prices, one per line · e.g. Waffle = 3.00<textarea rows="3" className={fieldClass} value={selected.pricesText ?? ''} onChange={(e) => setSelected({ ...selected, pricesText: e.target.value })} /></label><div><p className="text-xs font-semibold text-[#475569]">Stall and menu photos <span className="font-normal text-[#64748b]">(up to 5)</span></p><div className="mt-2 flex flex-wrap gap-2">{selectedImageUrls.map((url, index) => <div className="relative" key={`${url}-${index}`}><img src={url} alt={`Stall photo ${index + 1}`} className="h-20 w-20 rounded-lg border border-slate-200 object-cover"/><button type="button" onClick={() => removeImage(index)} className="absolute -right-1.5 -top-1.5 rounded-full bg-[#1a2b49] px-1.5 py-0.5 text-xs text-white" aria-label="Remove photo">×</button></div>)}{pendingFiles.map((file, index) => <div className="relative" key={`${file.name}-${index}`}><img src={previewUrls[index]} alt={file.name} className="h-20 w-20 rounded-lg border border-slate-200 object-cover"/><button type="button" onClick={() => setPendingFiles(pendingFiles.filter((_, i) => i !== index))} className="absolute -right-1.5 -top-1.5 rounded-full bg-[#1a2b49] px-1.5 py-0.5 text-xs text-white" aria-label="Remove photo">×</button></div>)}{selectedImageUrls.length + pendingFiles.length < 5 && <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-[#f8fafb] text-xs text-[#64748b] hover:border-[#2383c9]"><Plus size={18}/>Add photo<input type="file" accept="image/*" multiple className="hidden" onChange={(event) => { const files = Array.from(event.target.files || []); const available = 5 - selectedImageUrls.length - pendingFiles.length; setPendingFiles([...pendingFiles, ...files.slice(0, available)]); event.target.value = ''; }} /></label>}</div></div><button disabled={busy} onClick={saveStall} className={sharedAction}><Save size={15}/>Save stall</button></div> : <><div className="flex items-center justify-between gap-3"><p className="text-sm text-[#64748b]">Manage the stalls and their map positions.</p><button onClick={() => { setSelected({ ...emptyStall }); setPendingFiles([]); setMarkerImageFile(null); }} className={sharedAction}><Plus size={15}/>Add stall</button></div><div className="mt-4 space-y-2">{stalls.map((stall) => <div key={stall.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3"><span className="h-3 w-3 rounded-sm" style={{ background: categoryColor(stall.category) }}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#0f172a]">{stall.name}</p><p className="truncate text-xs text-[#64748b]">{categoryLabel(stall.category)} · {stall.hook}</p></div><button onClick={() => { setMarkerImageFile(null); setSelected({ ...stall, map_custom: Boolean(stall.map_custom), map_slot: stall.map_slot ?? getNumberedShopSlots(stalls).find((shop) => shop.id === stall.id)?.map_slot ?? null, pricesText: (stall.prices || []).map((p) => `${p.name} = ${p.price}`).join('\n') }); setPendingFiles([]); }} className="rounded-lg p-2 text-[#64748b] hover:bg-slate-100" aria-label={`Edit ${stall.name}`}><Pencil size={16}/></button><button onClick={() => setConfirmDelete(stall)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label={`Delete ${stall.name}`}><Trash2 size={16}/></button></div>)}</div><p className="mt-4 rounded-lg bg-[#f8fafb] p-3 text-xs text-[#64748b]">To move a stall, select its number on the map and click the new position.</p></>}</div>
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
  const [editingStallData, setEditingStallData] = useState(null);
  const [confirmStallDelete, setConfirmStallDelete] = useState(null);
  const [openNow, setOpenNow] = useState(false);
  const [now, setNow] = useState(Date.now());
  const refresh = useCallback(async () => { try { const { data } = await api.get('/christmas-market'); setMarket(data); } catch (error) { toast.error(error.response?.data?.message || 'Could not load the Christmas market'); } finally { setLoading(false); } }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const activeDay = market?.days.find((day) => now >= localDateTime(day.event_date, day.opens_at) && now < localDateTime(day.event_date, day.closes_at));
  const normalizedCategories = (value) => categoryList(value);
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
  const stalls = useMemo(() => {
    const allShops = getNumberedShopSlots(market?.stalls || []);
    allShops.push((market?.stalls || []).find((stall) => stall.name.trim().toLowerCase() === 'speise') || starterSpeiseShop());
    const fixed = (name, aliases, id, hook, description) => {
      const saved = (market?.stalls || []).find((stall) => aliases.includes(stall.name.trim().toLowerCase()));
      return saved ? { ...saved, name } : { ...starterSpeiseShop(), id, mapShop: false, localOnly: true, name, hook, description, prices: [{ name: 'Menu item', price: 'Ask at stall' }] };
    };
    allShops.push(fixed('Olive Tree Restaurant', ['olive tree restaurant', 'burger'], 'map-shop-olive-tree', 'Restaurant food and drinks', 'Menu and details for Olive Tree Restaurant.'));
    allShops.push(fixed('Leuchtfeuer-Kitchen', ['leuchtfeuer-kitchen', 'wurst'], 'map-shop-leuchtfeuer', 'Kitchen food and drinks', 'Menu and details for Leuchtfeuer-Kitchen.'));
    return allShops
      .filter((stall) => {
        if (filter !== 'all' && !normalizedCategories(stall.category).includes(filter)) return false;
        if (openNow && (!activeDay || now < localDateTime(activeDay.event_date, stall.opens_at || activeDay.opens_at) || now >= localDateTime(activeDay.event_date, stall.closes_at || activeDay.closes_at))) return false;
        const search = query.trim().toLowerCase();
        return !search || `${stall.name} ${stall.hook} ${stall.description} ${categoryLabel(stall.category)}`.toLowerCase().includes(search);
      })
      .sort((a, b) => {
        const featuredA = [1, 4].includes(Number(a.map_slot)) ? 1 : 0;
        const featuredB = [1, 4].includes(Number(b.map_slot)) ? 1 : 0;
        return featuredB - featuredA || Number(b.average_rating || 0) - Number(a.average_rating || 0) || Number(b.rating_count || 0) - Number(a.rating_count || 0) || Number(a.map_slot || 0) - Number(b.map_slot || 0) || String(a.name).localeCompare(String(b.name));
      });
  }, [market, filter, openNow, activeDay, now, query]);
  if (loading) return <div className="mx-auto max-w-6xl animate-pulse space-y-5"><div className="h-44 rounded-[1.7rem] bg-slate-200" /><div className="h-80 rounded-[1.7rem] bg-slate-200" /></div>;
  if (!market) return <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8 text-center text-[#708075]">The market information is not available right now. Please try again later.</div>;
  const nextDay = market.days.filter((day) => localDateTime(day.event_date, day.opens_at) > now).sort((a, b) => localDateTime(a.event_date, a.opens_at) - localDateTime(b.event_date, b.opens_at))[0];
  const currentLabel = activeDay ? 'Market is open' : nextDay ? 'Next opening' : 'Market schedule';
  return <div className="mx-auto max-w-7xl space-y-6 pb-36 font-sans animate-fade-in">
    <div className="flex items-center gap-2 text-xs font-medium text-[#64748b]"><span>Events</span><ChevronRight size={14} /><span>Weihnachtsmarkt</span></div>
    <section className="relative mb-5 overflow-hidden rounded-lg bg-[#1a2b49] px-5 pb-6 pt-10 text-white shadow-xs sm:px-7">
      <ChristmasTrees />
      <SnowCanvas />
      <ChristmasLights />
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-36 h-80 w-80 rounded-full border border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-20 h-64 w-64 rounded-full border border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute right-12 -top-8 h-44 w-44 rounded-full border border-white/10" />
      <div className="relative z-10">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-100">Events · {market.settings.location}</p><h1 className="mt-2 text-[30px] font-semibold leading-[37.5px] tracking-tight">{market.settings.title}</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-blue-100">{market.settings.description}</p></div><div className="flex items-start gap-3"><Countdown days={market.days}/>{isAdmin && <button onClick={() => setAdminOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"><Pencil size={15}/>Manage market</button>}</div></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-white/20 bg-white/10 p-4"><p className="text-xs font-medium text-blue-100">{currentLabel}</p>{activeDay ? <><p className="mt-1 text-lg font-semibold">Today, until {timeText(activeDay.closes_at)}</p><p className="mt-1 text-sm text-blue-100">{timeText(activeDay.opens_at)} – {timeText(activeDay.closes_at)}</p></> : nextDay ? <><p className="mt-1 text-lg font-semibold">{formatDay(nextDay.event_date)}</p><p className="mt-1 text-sm text-blue-100">{timeText(nextDay.opens_at)} – {timeText(nextDay.closes_at)}</p></> : <><p className="mt-1 text-lg font-semibold">Dates and hours</p><p className="mt-1 text-sm text-blue-100">This year’s opening days and times are listed on the schedule beside this card.</p></>}</div><div className="rounded-lg border border-white/20 bg-white/10 p-4"><p className="text-xs font-medium text-blue-100">Market schedule</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{market.days.map((day) => <span key={day.id} className="text-sm"><b>{new Date(`${dateKey(day.event_date)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</b> · {timeText(day.opens_at)}–{timeText(day.closes_at)}</span>)}</div></div></div>
      </div>
    </section>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(300px,.8fr)] xl:gap-6 lg:h-[calc(100dvh-12rem)] lg:min-h-[620px]"><section className="min-w-0 lg:sticky lg:top-4 lg:self-start"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-[#0f172a]">Find your way around</h2><p className="text-sm text-[#64748b]">Tap a shop for its menu, details and opening times.</p></div><span className="rounded-full bg-[#e4f2fe] px-3 py-1.5 text-xs font-medium text-[#2383c9]">{stalls.length} shops</span></div><MarketMap stalls={market.stalls} selected={selected} onSelect={(stall) => { const hours = stallHours(stall, activeDay); const isOpen = activeDay && now >= localDateTime(activeDay.event_date, hours.opens_at) && now < localDateTime(activeDay.event_date, hours.closes_at); setSelected({ ...stall, market_opens_at: hours.opens_at, market_closes_at: hours.closes_at, is_open: Boolean(isOpen) }); }} editable={isAdmin} /></section>
      <section className="min-w-0 lg:h-full lg:overflow-y-auto lg:pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><div className="mb-3 flex items-end justify-between gap-2"><div><h2 className="text-lg font-bold text-[#0f172a]">All stalls</h2><p className="text-sm text-[#64748b]">Compare menus and find your favourites.</p></div><span className="text-xs text-[#64748b]">{stalls.length} shown</span></div><div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"><Search size={16} className="shrink-0 text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search stalls or food" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"/><button onClick={() => setOpenNow((value) => !value)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${openNow ? 'bg-[#1a2b49] text-white' : 'bg-[#f8fafb] text-[#64748b]'}`}>{openNow ? 'Open now · On' : 'Open now'}</button></div><div className="mb-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{categories.map(({ id, label }) => <button key={id} onClick={() => setFilter(id)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition ${filter === id ? 'bg-[#1a2b49] text-white' : 'border border-slate-200 bg-white text-[#64748b] hover:bg-slate-50'}`}>{label}</button>)}</div><div className="space-y-2">{stalls.length ? stalls.map((stall) => { const hours = stallHours(stall, activeDay); const isOpen = activeDay && now >= localDateTime(activeDay.event_date, hours.opens_at) && now < localDateTime(activeDay.event_date, hours.closes_at); return <button key={stall.id} onClick={() => setSelected({ ...stall, market_opens_at: hours.opens_at, market_closes_at: hours.closes_at, is_open: Boolean(isOpen) })} className="group flex w-full items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-[#2383c9]/40 hover:shadow-sm"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-xs font-bold ${stall.marker_image_url ? 'bg-white text-[#1a2b49]' : 'text-[#1a2b49]'}`} style={!stall.marker_image_url ? { backgroundColor: `${categoryColor(stall.category)}12` } : undefined}>{stall.marker_image_url ? <img src={stall.marker_image_url} alt="" className="h-full w-full rounded-lg object-cover" /> : String(stall.name || "?").trim().slice(0,1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[#0f172a]">{stall.name}</span><span className="mt-0.5 block truncate text-sm text-[#64748b]">{stall.hook}</span><span className="block text-[10px] text-[#64748b]">{stall.map_slot ? `Shop ${stall.map_slot}` : stall.localOnly ? "Fixed shop" : "Map location"}</span><span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#64748b]"><Clock3 size={11}/>{timeText(stall.opens_at || activeDay?.opens_at)}–{timeText(stall.closes_at || activeDay?.closes_at)}{stall.images?.length > 0 && <span className="ml-2">· Menu photos</span>}</span></span><span className="flex shrink-0 flex-col items-end gap-1"><span className="inline-flex items-center gap-1"><RatingStars value={[1, 4].includes(Number(stall.map_slot)) && !stall.rating_count ? 5 : stall.average_rating} size={12}/><span className="text-[10px] font-medium text-[#64748b]">{stall.rating_count ? Number(stall.average_rating).toFixed(1) : [1, 4].includes(Number(stall.map_slot)) ? '5.0' : '—'}</span></span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${isOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{isOpen ? 'Open' : 'Closed'}</span></span></button>; }) : <div className="rounded-lg border border-slate-200 bg-white px-4 py-9 text-center text-sm text-[#64748b]">No stalls match this filter.</div>}</div></section></div>
    {selected && <StallModal stall={selected} canManage={isAdmin} onClose={() => setSelected(null)} onRated={(id, summary) => { setMarket((old) => ({ ...old, stalls: old.stalls.map((item) => item.id === id ? { ...item, ...summary } : item) })); setSelected((old) => old?.id === id ? { ...old, ...summary } : old); }} onEdit={() => { const isVirtualShop = selected.mapShop || selected.localOnly; setEditingStallId(isVirtualShop ? null : selected.id); setEditingStallData(isVirtualShop ? selected : null); setSelected(null); setAdminOpen(true); }} onDelete={() => setConfirmStallDelete(selected)} />}
    {adminOpen && isAdmin && <AdminModal market={market} initialStallId={editingStallId} initialStallData={editingStallData} onClose={() => { setAdminOpen(false); setEditingStallId(null); setEditingStallData(null); }} onStallsChanged={(change) => setMarket((old) => ({ ...old, stalls: change.type === 'delete' ? old.stalls.filter((stall) => stall.id !== change.id) : old.stalls.some((stall) => stall.id === change.stall.id) ? old.stalls.map((stall) => stall.id === change.stall.id ? change.stall : stall) : [...old.stalls, change.stall] }))} onSaved={(data) => { setMarket(data); setAdminOpen(false); setEditingStallId(null); setEditingStallData(null); }} />}
    <ConfirmModal open={Boolean(confirmStallDelete)} title="Delete stall?" message={`Delete ${confirmStallDelete?.name || 'this stall'} from the market?`} onCancel={() => setConfirmStallDelete(null)} onConfirm={deleteSelectedStall}/>
  </div>;
}

