import { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/store';
import { format, addDays, addHours, setHours, setMinutes } from 'date-fns';
import { Send, Clock, Calendar, Loader2, Type, Image, Video, Mic, Trash2, AlertCircle, CheckCircle, XCircle, X } from 'lucide-react';
import Toast from '../components/Toast';

const STATUS_TYPES = [
  { value: 'text', label: 'Text', icon: Type },
  { value: 'image', label: 'Image', icon: Image },
  { value: 'video', label: 'Video', icon: Video },
  { value: 'audio', label: 'Audio', icon: Mic },
];

const statusConfig = {
  pending: { icon: Clock, color: 'text-yellow-500', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-200', label: 'Pending' },
  sent: { icon: CheckCircle, color: 'text-green-500', bgColor: 'bg-green-50', borderColor: 'border-green-200', label: 'Sent' },
  failed: { icon: XCircle, color: 'text-red-500', bgColor: 'bg-red-50', borderColor: 'border-red-200', label: 'Failed' },
  cancelled: { icon: XCircle, color: 'text-gray-400', bgColor: 'bg-gray-50', borderColor: 'border-gray-200', label: 'Cancelled' },
};

export default function StatusTab() {
  const { statuses, fetchStatuses, scheduleStatus, deleteStatus, loading } = useStore();

  const [statusType, setStatusType] = useState('text');
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [quickSchedule, setQuickSchedule] = useState('');
  const [toast, setToast] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchStatuses();
    const now = new Date();
    setScheduledDate(format(now, 'yyyy-MM-dd'));
    setScheduledTime(format(setMinutes(setHours(now, now.getHours() + 1), 0), 'HH:mm'));
  }, []);

  const getScheduledDateTime = () => {
    if (quickSchedule) {
      const now = new Date();
      if (quickSchedule === '30min') return new Date(now.getTime() + 30 * 60 * 1000);
      if (quickSchedule === '1hour') return addHours(now, 1);
      if (quickSchedule === 'tomorrow') return setMinutes(setHours(addDays(now, 1), 9), 0);
    }
    return new Date(`${scheduledDate}T${scheduledTime}`);
  };

  const handleQuickSchedule = (option) => {
    setQuickSchedule(option);
    if (option) {
      const dt = (() => {
        const now = new Date();
        if (option === '30min') return new Date(now.getTime() + 30 * 60 * 1000);
        if (option === '1hour') return addHours(now, 1);
        return setMinutes(setHours(addDays(now, 1), 9), 0);
      })();
      setScheduledDate(format(dt, 'yyyy-MM-dd'));
      setScheduledTime(format(dt, 'HH:mm'));
    }
  };

  const handleTypeChange = (type) => {
    setStatusType(type);
    setMediaFile(null);
    setMediaPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setMediaFile(file);
    const url = URL.createObjectURL(file);
    setMediaPreview(url);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const scheduledDateTime = getScheduledDateTime();
    if (scheduledDateTime <= new Date()) {
      setToast({ message: 'Scheduled time must be in the future', type: 'error' });
      return;
    }
    if (statusType === 'text' && !text.trim()) {
      setToast({ message: 'Enter some text for your status', type: 'error' });
      return;
    }
    if (statusType !== 'text' && !mediaFile) {
      setToast({ message: 'Please select a media file', type: 'error' });
      return;
    }

    const formData = new FormData();
    formData.append('scheduledTime', scheduledDateTime.toISOString());
    if (statusType === 'text') {
      formData.append('text', text.trim());
    } else {
      formData.append('media', mediaFile);
      if (caption.trim()) formData.append('caption', caption.trim());
    }

    try {
      await scheduleStatus(formData);
      setText('');
      setCaption('');
      setMediaFile(null);
      setMediaPreview(null);
      setQuickSchedule('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setToast({ message: 'Status scheduled successfully!', type: 'success' });
    } catch (err) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteStatus(id);
      setToast({ message: 'Status deleted', type: 'success' });
    } catch (err) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const accept = statusType === 'image' ? 'image/*' : statusType === 'video' ? 'video/*' : 'audio/*';

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="bg-white rounded-xl shadow-sm p-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-6 flex items-center gap-2">
          <Clock className="w-5 h-5 text-whatsapp-green" />
          Schedule a Status
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Type selector */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Status Type</label>
            <div className="flex gap-2">
              {STATUS_TYPES.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" onClick={() => handleTypeChange(value)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${statusType === value ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  <Icon className="w-4 h-4" /> {label}
                </button>
              ))}
            </div>
          </div>

          {/* Content */}
          {statusType === 'text' ? (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status Text</label>
              <textarea value={text} onChange={(e) => setText(e.target.value)}
                placeholder="What's on your mind?" rows={4}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent resize-none" />
              <p className="text-xs text-gray-400 mt-1">{text.length} / 700 characters</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {statusType === 'image' ? 'Image' : statusType === 'video' ? 'Video' : 'Audio'} File
                </label>
                <input ref={fileInputRef} type="file" accept={accept} onChange={handleFileChange}
                  className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-whatsapp-green/10 file:text-whatsapp-green hover:file:bg-whatsapp-green/20" />
              </div>

              {mediaPreview && statusType === 'image' && (
                <div className="relative inline-block">
                  <img src={mediaPreview} alt="preview" className="max-h-48 rounded-xl object-cover" />
                  <button type="button" onClick={() => { setMediaFile(null); setMediaPreview(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                    className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 hover:bg-black/70">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
              {mediaPreview && statusType === 'video' && (
                <video src={mediaPreview} controls className="max-h-48 rounded-xl w-full" />
              )}
              {mediaPreview && statusType === 'audio' && (
                <audio src={mediaPreview} controls className="w-full" />
              )}

              {statusType !== 'audio' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Caption (optional)</label>
                  <input type="text" value={caption} onChange={(e) => setCaption(e.target.value)}
                    placeholder="Add a caption..."
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
                </div>
              )}
            </div>
          )}

          {/* Schedule time */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">When to Post</label>
            <div className="flex gap-2 mb-4">
              {[{ value: '30min', label: '30 min' }, { value: '1hour', label: '1 hour' }, { value: 'tomorrow', label: 'Tomorrow 9 AM' }].map((opt) => (
                <button key={opt.value} type="button" onClick={() => handleQuickSchedule(quickSchedule === opt.value ? '' : opt.value)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${quickSchedule === opt.value ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex gap-4">
              <div className="flex-1 relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input type="date" value={scheduledDate} onChange={(e) => { setScheduledDate(e.target.value); setQuickSchedule(''); }}
                  min={format(new Date(), 'yyyy-MM-dd')}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
              </div>
              <div className="w-32 relative">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input type="time" value={scheduledTime} onChange={(e) => { setScheduledTime(e.target.value); setQuickSchedule(''); }}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
              </div>
            </div>
            {scheduledDate && scheduledTime && (
              <p className="mt-2 text-sm text-gray-500">Will post: {format(getScheduledDateTime(), "EEEE, MMMM d 'at' h:mm a")}</p>
            )}
          </div>

          <button type="submit" disabled={loading}
            className={`w-full py-4 px-6 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-whatsapp-green hover:bg-whatsapp-dark'}`}>
            {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Scheduling...</> : <><Send className="w-5 h-5" /> Schedule Status</>}
          </button>
        </form>
      </div>

      {/* Scheduled statuses list */}
      {statuses.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Scheduled Statuses</h3>
          {statuses.map((s) => {
            const cfg = statusConfig[s.status] || statusConfig.pending;
            const Icon = cfg.icon;
            const mediaType = s.media_mime_type
              ? (s.media_mime_type.startsWith('video') ? 'Video' : s.media_mime_type.startsWith('audio') ? 'Audio' : 'Image')
              : 'Text';
            return (
              <div key={s.id} className={`bg-white rounded-xl shadow-sm border-l-4 ${cfg.borderColor} p-4`}>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${cfg.bgColor}`}>
                      <Icon className={`w-5 h-5 ${cfg.color}`} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-800">{mediaType} Status</p>
                      <p className="text-sm text-gray-500">{format(new Date(s.scheduled_time), "MMM d, yyyy 'at' h:mm a")}</p>
                      {s.message && <p className="text-sm text-gray-600 mt-1 truncate max-w-xs">{s.message}</p>}
                      {s.media_url && (
                <p className="text-xs text-gray-400 mt-0.5">
                  <a href={`/api/statuses/media/${s.media_url.split('/').pop()}`} target="_blank" rel="noreferrer" className="underline">View media</a>
                </p>
              )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 ${cfg.bgColor} ${cfg.color} text-xs rounded-lg font-medium`}>{cfg.label}</span>
                    {s.status === 'pending' && (
                      <button onClick={() => handleDelete(s.id)}
                        className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {s.error_message && (
                      <span className="text-xs text-red-500 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />{s.error_message}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
