import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  Pin,
  AlertTriangle,
  Plus,
  X,
  Trash2,
  Edit2,
  ImagePlus,
  Eye,
  EyeOff,
  SmilePlus,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useSocket } from '../../context/SocketContext.jsx';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

import Modal from '../../components/layout/Modal.jsx';
import ConfirmModal from '../../components/layout/ConfirmModal.jsx';
import { ACADEMIC_TRACKS, getClassesForTrack } from '../../utils/academicTracks';
import { useLocation } from 'react-router-dom';

export default function AnnouncementsPage() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const socket = useSocket();
  const location = useLocation();

  const [announcements, setAnnouncements] = useState([]);
  const [hiddenViews, setHiddenViews] = useState({});
  const [openReactionPicker, setOpenReactionPicker] = useState(null);
  const [activeTab, setActiveTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [fullScreenImage, setFullScreenImage] = useState(null);

  // Create / Edit modal (shared)
  const [showModal, setShowModal] = useState(false);
  const [editingAnn, setEditingAnn] = useState(null); // null = create, object = edit
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [scope, setScope] = useState('school_wide');
  const [targetTrack, setTargetTrack] = useState(user?.academic_track || 'IB');
  const [targetTracks, setTargetTracks] = useState(user?.academic_track ? [user.academic_track] : ['IB']);
  const [targetClass, setTargetClass] = useState('');
  const [targetMentorId, setTargetMentorId] = useState('');
  const [mentorsForClass, setMentorsForClass] = useState([]);
  const [loadingMentors, setLoadingMentors] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isUrgent, setIsUrgent] = useState(false);
  const [pollEnabled, setPollEnabled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmState, setConfirmState] = useState({ open: false, id: null });

  const canPost = user && (['super_admin', 'sv_committee', 'teacher', 'student_leader', 'committee', 'mentor'].includes(user.role) || user.can_post_school_wide);

  // Scope options available per role
  const canPostSchoolWide = ['super_admin', 'sv_committee', 'teacher'].includes(user?.role) || Boolean(user?.can_post_school_wide);
  const canPostTrack      = ['super_admin', 'sv_committee', 'teacher', 'student_leader', 'committee'].includes(user?.role);
  const canPostMentorGroup = user?.role === 'mentor';
  const isTrackBroadcaster = ['student_leader', 'committee'].includes(user?.role);
  const availableBroadcastTracks = user?.academic_track === 'IB' ? ['IB'] : ['MINT', 'Abitur', 'Agrar'];

  useEffect(() => {
    if (!isTrackBroadcaster) return;
    const ownTrack = user?.academic_track || 'IB';
    setTargetTrack(ownTrack);
    setTargetTracks([ownTrack]);
  }, [user?.role, user?.academic_track]);

  const fetchMentorsForClass = async (track, classYr) => {
    if (!track || !classYr) { setMentorsForClass([]); setTargetMentorId(''); return; }
    setLoadingMentors(true);
    try {
      const res = await api.get(`/mentor-groups?academic_track=${track}&class_year=${encodeURIComponent(classYr)}`);
      setMentorsForClass(res.data || []);
      setTargetMentorId('');
    } catch {
      setMentorsForClass([]);
    } finally {
      setLoadingMentors(false);
    }
  };

  const openCreateModal = () => {
    setEditingAnn(null);
    // Default scope based on role
    const defaultScope = canPostSchoolWide ? 'school_wide' : canPostTrack ? 'academic_track' : 'mentor_group';
    setTitle(''); setBody(''); setScope(defaultScope);
    setExpiresAt('');
    setImageFile(null); setImagePreview('');
    const ownTrack = user?.academic_track || 'IB';
    setTargetTrack(ownTrack);
    setTargetTracks([ownTrack]);
    setTargetClass(user?.role === 'mentor' ? (user?.class_year || '') : '');
    setTargetMentorId(''); setMentorsForClass([]);
    setIsPinned(false); setIsUrgent(false);
    setPollEnabled(false);
    setShowModal(true);
  };

  const openEditModal = (ann) => {
    setEditingAnn(ann);
    setTitle(ann.title || '');
    setBody(ann.body || '');
    setExpiresAt(ann.expires_at ? new Date(ann.expires_at).toISOString().slice(0, 16) : '');
    setImageFile(null); setImagePreview(ann.image_url || '');
    setScope(ann.scope || 'school_wide');
    setTargetTrack(ann.target_track || user?.academic_track || 'IB');
    setTargetTracks(ann.target_tracks?.length ? ann.target_tracks : [ann.target_track || user?.academic_track || 'IB']);
    setTargetClass(ann.target_class || '');
    setTargetMentorId('');
    setMentorsForClass([]);
    if (ann.target_class) {
      fetchMentorsForClass(ann.target_track || user?.academic_track || 'IB', ann.target_class)
        .then(() => setTargetMentorId(ann.target_mentor_group_id || ''));
    }
    setIsPinned(ann.is_pinned || false);
    setIsUrgent(ann.is_urgent || false);
    setPollEnabled(ann.poll_enabled || false);
    setShowModal(true);
  };

  useEffect(() => { fetchAnnouncements(); }, []);

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('announcement');
    if (!id || !announcements.some((announcement) => announcement.id === id)) return;
    requestAnimationFrame(() => document.getElementById(`announcement-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }, [announcements, location.search]);

  useEffect(() => {
    if (!socket) return;
    const handleDataChanged = (event) => {
      if (event.detail?.entity === 'announcement') fetchAnnouncements();
    };
    const handleReactionChanged = ({ announcement_id, reaction_counts, user_id, reaction, active }) => {
      setAnnouncements((current) => current.map((item) => {
        if (item.id !== announcement_id) return item;
        const userReactions = item.user_reactions || [];
        const isCurrentUser = user_id === user?.id;
        const nextUserReactions = isCurrentUser
          ? active ? [...new Set([...userReactions, reaction])] : userReactions.filter((value) => value !== reaction)
          : userReactions;
        return { ...item, reaction_counts, user_reactions: nextUserReactions };
      }));
    };
    window.addEventListener('blunder:data-changed', handleDataChanged);
    socket.on('announcement_reaction_changed', handleReactionChanged);
    return () => {
      window.removeEventListener('blunder:data-changed', handleDataChanged);
      socket.off('announcement_reaction_changed', handleReactionChanged);
    };
  }, [socket, user?.id]);

  const fetchAnnouncements = async () => {
    setLoading(true);
    try {
      const res = await api.get('/announcements');
      setAnnouncements(res.data.announcements || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnnouncement = async (e) => {
    e.preventDefault();
    if (!title || !body) return;
    setSubmitting(true);
    const payload = new FormData();
    payload.append('title', title);
    payload.append('body', body);
    payload.append('scope', scope);
    const announcementTracks = scope === 'academic_track'
      ? (isTrackBroadcaster ? targetTracks : [targetTrack])
      : [];
    payload.append('target_track', announcementTracks[0] || '');
    payload.append('target_tracks', JSON.stringify(announcementTracks));
    payload.append('target_class', scope === 'academic_track' && !isTrackBroadcaster && targetClass ? targetClass : '');
    payload.append('target_mentor_group_id', scope === 'academic_track' && targetClass && targetMentorId
      ? targetMentorId
      : scope === 'mentor_group' ? user?.mentor_group_id || '' : '');
    payload.append('is_pinned', String(isPinned));
    payload.append('is_urgent', String(isUrgent));
    payload.append('poll_enabled', String(pollEnabled));
    payload.append('expires_at', expiresAt);
    if (imageFile) payload.append('image', imageFile);
    try {
      if (editingAnn) {
        await api.put(`/announcements/${editingAnn.id}`, payload);
        toast.success('Announcement updated!');
      } else {
        await api.post('/announcements', payload);
        toast.success('Announcement broadcasted!');
      }
      setShowModal(false);
      setEditingAnn(null);
      setTitle(''); setBody(''); setIsPinned(false); setIsUrgent(false);
      setExpiresAt('');
      setImageFile(null); setImagePreview('');
      setTargetClass(''); setTargetMentorId(''); setMentorsForClass([]);
      fetchAnnouncements();
    } catch (err) {
      toast.error(err.response?.data?.message || (editingAnn ? 'Failed to update' : 'Failed to post announcement'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    setConfirmState({ open: true, id });
  };

  const doDelete = async () => {
    try {
      await api.delete(`/announcements/${confirmState.id}`);
      toast.success('Announcement removed');
      fetchAnnouncements();
    } catch (err) {
      toast.error('Could not delete announcement');
    } finally {
      setConfirmState({ open: false, id: null });
    }
  };

  const react = async (ann, reaction) => {
    try {
      const previous = ann.user_reactions || [];
      const removing = previous.includes(reaction);
      const next = removing ? previous.filter((item) => item !== reaction) : [...previous, reaction];
      const counts = { ...(ann.reaction_counts || {}) };
      counts[reaction] = Math.max(0, (counts[reaction] || 0) + (removing ? -1 : 1));
      setAnnouncements((items) => items.map((item) => item.id === ann.id ? { ...item, user_reactions: next, reaction_counts: counts } : item));
      const { data } = await api.post(`/announcements/${ann.id}/reactions`, { reaction });
      setAnnouncements((items) => items.map((item) => item.id === ann.id
        ? { ...item, reaction_counts: data.reaction_counts } : item));
    } catch {
      toast.error('Could not save reaction');
      fetchAnnouncements();
    }
  };

  const vote = async (ann, answer) => {
    try {
      await api.post(`/announcements/${ann.id}/vote`, { answer });
      fetchAnnouncements();
    } catch (err) { toast.error(err.response?.data?.message || 'Could not save your vote'); }
  };

  const filtered = announcements.filter((a) =>
    activeTab === 'all' ? true : a.scope === activeTab
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in font-sans">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[30px] font-semibold leading-[37.5px] text-[#0f172a] tracking-tight">
              {t('announcements.title', 'Announcements')}
            </h1>

          </div>
          <p className="text-[16px] font-normal leading-[24px] text-[#64748b] mt-0.5">
            Centralised updates replacing scattered WhatsApp groups across school, tracks, and mentor groups.
          </p>
        </div>

        {canPost && (
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1a2b49] hover:bg-[#14223b] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors self-start md:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('New announcement')}</span>
          </button>
        )}
      </div>

      {/* Scope Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: 'all', label: t('announcements.all', 'All') },
          { key: 'school_wide', label: t('announcements.schoolWide', 'School-wide') },
          { key: 'academic_track', label: `${user?.academic_track || 'Academic'} Track` },
          { key: 'mentor_group', label: t('announcements.mentorGroup', 'Mentor Group') },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === tab.key
                ? 'bg-[#1a2b49] text-white shadow-xs'
                : 'bg-white text-[#64748b] border border-slate-200/70 hover:border-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Announcements List */}
      {loading ? (
        <div className="p-12 text-center text-xs text-[#64748b]">Loading announcements...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Bell className="mx-auto mb-3 h-9 w-9 text-slate-300" />
          <p className="text-lg font-semibold text-slate-800">No announcements in this category</p>
          <p className="mt-1 text-sm text-slate-500">Check back later or view all announcements.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((ann) => (
            <div
              key={ann.id}
              id={`announcement-${ann.id}`}
              className={`p-4 md:p-5 rounded-lg bg-white border transition-all ${
                ann.is_urgent
                  ? 'border-red-200 bg-red-50/20'
                  : ann.is_pinned
                  ? 'border-[#2383c9]/30 bg-[#e4f2fe]/20'
                  : 'border-slate-200/70'
              } shadow-xs`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-sm text-[10px]  font-bold uppercase tracking-wider bg-[#e4f2fe] text-[#2383c9] border border-[#2383c9]/30">
                    {ann.scope.replace('_', ' ')}
                  </span>
                  {(ann.target_tracks?.length > 0 || ann.target_track) && (
                    <span className="px-2.5 py-0.5 rounded-sm text-[10px]  border border-purple-200 font-bold uppercase tracking-wider bg-purple-50 text-purple-600">
                      {(ann.target_tracks?.length ? ann.target_tracks : [ann.target_track]).map((track) => track === 'Abitur' ? 'ABITUR' : track).join(', ')} {ann.target_class ? `• ${ann.target_class}` : ''}
                    </span>
                  )}
                  {ann.is_pinned && (
                    <span className="flex items-center gap-1 px-2.5 py-0.5 border border-[#f97316]/30 rounded-sm text-[10px] font-bold bg-[#fff7ed] text-[#f97316]">
                      <Pin className="w-2.5 h-2.5 fill-[#f97316]" />
                      PINNED
                    </span>
                  )}
                  {ann.is_urgent && (
                    <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-sm  text-[10px] font-bold bg-red-50 text-red-600 border border-red-200">
                      <AlertTriangle className="w-2.5 h-2.5" />
                      URGENT
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-[#64748b]">
                    {ann.created_at ? format(new Date(ann.created_at), 'd MMM yyyy, HH:mm') : ''}
                  </span>
                  {(user?.id === ann.created_by || user?.role === 'super_admin') && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(ann)}
                        className="p-1.5 text-[#64748b] hover:text-[#2383c9] hover:bg-[#e4f2fe] rounded-lg transition-colors"
                        title="Edit announcement"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(ann.id)}
                        className="p-1.5 text-[#64748b] hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {ann.expires_at && <p className="mt-2 text-xs text-[#64748b]">Expires {format(new Date(ann.expires_at), 'd MMM yyyy, HH:mm')}</p>}

              {ann.image_url && (
                <button
                  type="button"
                  onClick={() => setFullScreenImage({ src: ann.image_url, alt: ann.title || 'Announcement image' })}
                  className="mb-2 block w-full overflow-hidden rounded-lg border border-slate-100 text-left md:float-right md:ml-5 md:mb-2 md:w-52"
                  aria-label={`View image for ${ann.title || 'announcement'} full screen`}
                >
                  <img
                    src={ann.image_url}
                    alt={ann.title || 'Announcement'}
                    className="h-40 w-full cursor-zoom-in object-cover transition hover:opacity-90 md:h-32"
                  />
                </button>
              )}

              <h2 className="text-base md:text-lg font-bold text-[#0f172a] mt-3 break-words">{ann.title}</h2>
              <p className="text-xs md:text-sm text-[#64748b] mt-2 leading-relaxed whitespace-pre-line">
                {ann.body}
              </p>

              <div className="flex items-center gap-2 mt-4 flex-wrap">
                {[...new Set(['👍', '❤️', '😂', ...Object.keys(ann.reaction_counts || {}), ...(ann.user_reactions || [])])].map((emoji) => {
                  const count = ann.reaction_counts?.[emoji] ?? ({ '❤️': ann.heart_count, '👍': ann.like_count, '😂': ann.laugh_count }[emoji] || 0);
                  const active = ann.user_reactions?.includes(emoji) || ({ '❤️': ann.user_hearted, '👍': ann.user_liked, '😂': ann.user_laughed }[emoji]);
                  return <button key={emoji} onClick={() => react(ann, emoji)} title={emoji} className={`px-2 py-1 rounded-full border text-xs ${active ? 'bg-[#e4f2fe] border-[#2383c9] text-[#1a2b49]' : 'border-slate-200 text-[#64748b] hover:bg-slate-50'}`}>{emoji}{count ? ` ${count}` : ''}</button>;
                })}
                <div className="relative">
                  <button type="button" onClick={() => setOpenReactionPicker(openReactionPicker === ann.id ? null : ann.id)} className="w-8 h-8 rounded-full border border-slate-200 text-[#64748b] hover:bg-slate-50 flex items-center justify-center" aria-label="More reactions"><SmilePlus className="w-4 h-4" /></button>
                  {openReactionPicker === ann.id && <div className="absolute z-20 bottom-10 left-0 w-64 p-2 bg-white border border-slate-200 rounded-xl shadow-lg grid grid-cols-8 gap-1">{['😍','😎','😮','😢','😡','🎉','👏','🙏','🔥','💯','🥰','🤔','🙌','💪','✅','❌','⭐','💐','🤩','🤣','😴','🤗','👀','💙','💚','🧡','🤍','💜','😇','🤝','🍾','🥳'].map((emoji) => <button key={emoji} type="button" onClick={() => { react(ann, emoji); setOpenReactionPicker(null); }} className="w-7 h-7 rounded hover:bg-slate-100 text-lg" aria-label={`React ${emoji}`}>{emoji}</button>)}</div>}
                </div>
                {ann.poll_enabled && <div className="flex items-center gap-2 ml-2 text-xs">
                  <span className="text-[#64748b]">Poll:</span>
                  <button onClick={() => vote(ann, 'yes')} className={`px-2.5 py-1 rounded-full border ${ann.user_vote === 'yes' ? 'bg-green-50 border-green-400 text-green-700' : 'border-slate-200'}`}>Yes · {ann.yes_count || 0}</button>
                  <button onClick={() => vote(ann, 'no')} className={`px-2.5 py-1 rounded-full border ${ann.user_vote === 'no' ? 'bg-red-50 border-red-400 text-red-700' : 'border-slate-200'}`}>No · {ann.no_count || 0}</button>
                </div>}
                <button type="button" onClick={() => setHiddenViews((prev) => ({ ...prev, [ann.id]: !prev[ann.id] }))} className="ml-auto inline-flex items-center gap-1 text-xs text-[#64748b]" title={hiddenViews[ann.id] ? 'Show views' : 'Hide views'} aria-label={hiddenViews[ann.id] ? 'Show view count' : 'Hide view count'}>{hiddenViews[ann.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />} {hiddenViews[ann.id] ? '•••' : ann.view_count || 0}</button>
              </div>

              <div className="clear-both pt-3 mt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-[#64748b]">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-[#e4f2fe] text-[#2383c9] flex items-center justify-center font-bold text-[10px] overflow-hidden">
                    {ann.author_avatar ? (
                      <img src={ann.author_avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      ann.author_name?.charAt(0) || 'A'
                    )}
                  </div>
                  <span className="font-medium text-[#0f172a]">{ann.author_name || 'Campus Admin'}</span>
                </div>
                <span className="text-[11px] text-[#64748b]">Stiftung Louisenlund</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Announcement Modal */}
      {showModal && (
        <Modal onClose={() => setShowModal(false)} maxWidth="max-w-lg">
          <div className="p-6 space-y-5 font-sans">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <h3 className="font-bold text-[18px] text-[#0f172a]">{editingAnn ? 'Edit Announcement' : 'New Announcement'}</h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#64748b] hover:bg-slate-100 hover:text-[#0f172a] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAnnouncement} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Autumn Donation Drive Starts Monday"
                  className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Expiration date (optional)</label>
                <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} min={new Date().toISOString().slice(0, 16)} className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Audience</label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors"
                >
                  {canPostSchoolWide && <option value="school_wide">School-wide (All Students & Staff)</option>}
                  {canPostTrack && <option value="academic_track">Academic Track</option>}
                  {canPostMentorGroup && <option value="academic_track">My Class</option>}
                  {canPostMentorGroup && <option value="mentor_group">My Mentor Group</option>}
                </select>
              </div>

              {scope === 'academic_track' && user?.role === 'mentor' && (
                <div className="rounded-lg border border-[#2383c9]/20 bg-[#e4f2fe]/50 px-3.5 py-3 text-xs text-[#1a2b49]">
                  This announcement will be shared with students in your class: <strong>{user.academic_track} · {user.class_year}</strong>.
                </div>
              )}

              {scope === 'academic_track' && user?.role !== 'mentor' && (
                <div className="space-y-3">
                  {isTrackBroadcaster ? (
                    user?.academic_track === 'IB' ? (
                      <div className="rounded-lg border border-[#2383c9]/20 bg-[#e4f2fe]/50 px-3.5 py-3 text-xs text-[#1a2b49]">
                        This announcement will be shared with the <strong>IB</strong> system only.
                      </div>
                    ) : (
                      <fieldset className="space-y-2">
                        <legend className="mb-1.5 text-xs font-semibold text-[#0f172a]">Systems to announce to</legend>
                        <p className="text-[11px] text-[#64748b]">Choose one, two, or all three systems.</p>
                        <div className="grid gap-2 sm:grid-cols-3">
                          {availableBroadcastTracks.map((track) => (
                            <label key={track} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${targetTracks.includes(track) ? 'border-[#2383c9] bg-[#e4f2fe]/60 text-[#1a2b49]' : 'border-slate-200 bg-white text-[#64748b] hover:border-slate-300'}`}>
                              <input
                                type="checkbox"
                                checked={targetTracks.includes(track)}
                                disabled={track === user?.academic_track}
                                onChange={(event) => {
                                  const next = event.target.checked
                                    ? [...targetTracks, track]
                                    : targetTracks.filter((selected) => selected !== track);
                                  setTargetTracks(next);
                                  if (next.length) setTargetTrack(next[0]);
                                  setTargetClass('');
                                  setTargetMentorId('');
                                }}
                                className="h-4 w-4 accent-[#1a2b49]"
                              />
                              {track === 'Abitur' ? 'ABITUR' : track}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Target Track</label>
                      <select
                        value={targetTrack}
                        onChange={(e) => {
                          setTargetTrack(e.target.value);
                          setTargetClass('');
                          setMentorsForClass([]);
                          setTargetMentorId('');
                        }}
                        className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors"
                      >
                        {ACADEMIC_TRACKS.map((track) => <option key={track} value={track}>{track}</option>)}
                      </select>
                    </div>
                  )}

                  {!isTrackBroadcaster && <><div>
                    <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Target Class / Year Level</label>
                    <select
                      value={targetClass}
                      onChange={(e) => {
                        const cls = e.target.value;
                        setTargetClass(cls);
                        if (cls) fetchMentorsForClass(targetTrack, cls);
                        else { setMentorsForClass([]); setTargetMentorId(''); }
                      }}
                      className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors"
                    >
                      <option value="">All Classes in {targetTrack}</option>
                      {getClassesForTrack(targetTrack).map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>

                  {targetClass && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Mentor Group</label>
                      {loadingMentors ? (
                        <div className="text-xs text-[#64748b] py-1">Loading mentor groups...</div>
                      ) : mentorsForClass.length > 0 ? (
                        <select
                          value={targetMentorId}
                          onChange={(e) => setTargetMentorId(e.target.value)}
                          className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors"
                        >
                          <option value="">All mentor groups in {targetClass}</option>
                          {mentorsForClass.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      ) : (
                        <div className="text-xs text-[#64748b] p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                          No mentor groups found for {targetTrack} / {targetClass}
                        </div>
                      )}
                    </div>
                  )}
                  </>}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Message</label>
                <textarea
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write the announcement details..."
                  className="w-full bg-[#f8fafb] text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2383c9] transition-colors resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">Photo (optional)</label>
                <label className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-lg border border-dashed border-slate-300 text-xs text-[#64748b] hover:bg-slate-50 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#2383c9]" />
                  <span>{imageFile?.name || (imagePreview ? 'Replace announcement photo' : 'Choose a photo')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setImageFile(file);
                      setImagePreview(URL.createObjectURL(file));
                    }}
                  />
                </label>
                {imagePreview && <img src={imagePreview} alt="Preview" className="mt-2 w-full h-32 object-cover rounded-lg border border-slate-100" />}
              </div>

              <div className="flex items-center gap-6 p-3 bg-slate-50 rounded-lg border border-slate-100">
                <label className="flex items-center gap-2 text-xs font-medium text-[#0f172a] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="rounded text-[#2383c9]"
                  />
                  <Pin className="w-3 h-3 text-[#f97316]" />
                  <span>Pin to top</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#0f172a] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isUrgent}
                    onChange={(e) => setIsUrgent(e.target.checked)}
                    className="rounded text-red-500"
                  />
                  <AlertTriangle className="w-3 h-3 text-red-500" />
                  <span>Mark as Urgent</span>
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#0f172a] cursor-pointer">
                <input type="checkbox" checked={pollEnabled} onChange={(e) => setPollEnabled(e.target.checked)} className="rounded text-[#2383c9]" />
                Add optional Yes / No poll
              </label>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#64748b] hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#1a2b49] hover:bg-[#14223b] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {submitting ? (editingAnn ? 'Saving...' : 'Broadcasting...') : (editingAnn ? 'Save Changes' : 'Publish Announcement')}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}
      {fullScreenImage && createPortal(
        <div
          className="fixed inset-0 z-[11000] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-black p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen announcement image"
          onClick={() => setFullScreenImage(null)}
        >
          <button
            type="button"
            onClick={() => setFullScreenImage(null)}
            className="absolute right-4 top-4 z-10 rounded-full bg-[#1a2b49] p-3 text-white shadow-lg hover:bg-[#263b60]"
            aria-label="Close full-screen image"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={fullScreenImage.src}
            alt={fullScreenImage.alt}
            className="max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] object-contain sm:max-h-[calc(100dvh-4rem)] sm:max-w-[calc(100vw-4rem)]"
            onClick={(event) => event.stopPropagation()}
          />
        </div>,
        document.body,
      )}
      <ConfirmModal
        open={confirmState.open}
        title="Delete announcement?"
        message="This will permanently remove this announcement for all students."
        confirmLabel="Delete"
        onConfirm={doDelete}
        onCancel={() => setConfirmState({ open: false, id: null })}
      />
    </div>
  );
}
