import { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/store';
import { format, addDays, addHours, setHours, setMinutes } from 'date-fns';
import { Send, Clock, Users, User, MessageSquare, Calendar, Loader2, Phone, Radio, Smile, Paperclip, X, Eye } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';
import Toast from '../components/Toast';

function mergeById(...lists) {
  const map = new Map();
  lists.flat().forEach(item => {
    if (item?.id) map.set(item.id, { ...map.get(item.id), ...item });
  });
  return Array.from(map.values());
}

export default function ScheduleTab() {
  const { contacts, chats, channels, fetchContacts, fetchChats, fetchChannels, scheduleMessage, loading } = useStore();

  const [message, setMessage] = useState('');
  const [recipientType, setRecipientType] = useState('contact');
  const [selectedContact, setSelectedContact] = useState(null);
  const [selectedChat, setSelectedChat] = useState(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isGroup, setIsGroup] = useState(false);
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [quickSchedule, setQuickSchedule] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [caption, setCaption] = useState('');
  const [viewOnce, setViewOnce] = useState(false);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const emojiPickerRef = useRef(null);

  useEffect(() => {
    fetchContacts();
    fetchChats();
    fetchChannels();
    const now = new Date();
    setScheduledDate(format(now, 'yyyy-MM-dd'));
    setScheduledTime(format(setMinutes(setHours(now, now.getHours() + 1), 0), 'HH:mm'));
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target)) {
        setShowEmojiPicker(false);
      }
    };
    if (showEmojiPicker) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showEmojiPicker]);

  const onEmojiClick = (emojiData) => {
    const ta = textareaRef.current;
    if (!ta) { setMessage(m => m + emojiData.emoji); return; }
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const newMsg = message.slice(0, start) + emojiData.emoji + message.slice(end);
    setMessage(newMsg);
    setTimeout(() => { ta.selectionStart = ta.selectionEnd = start + emojiData.emoji.length; ta.focus(); }, 0);
  };

  const handleMediaChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setMediaFile(file);
    setMediaPreview(URL.createObjectURL(file));
  };

  const clearMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    setCaption('');
    setViewOnce(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const getScheduledDateTime = () => {
    if (quickSchedule) {
      const now = new Date();
      switch (quickSchedule) {
        case '30min': return new Date(now.getTime() + 30 * 60 * 1000);
        case '1hour': return addHours(now, 1);
        case 'tomorrow': return setMinutes(setHours(addDays(now, 1), 9), 0);
      }
    }
    return new Date(`${scheduledDate}T${scheduledTime}`);
  };

  const handleQuickSchedule = (option) => {
    setQuickSchedule(option);
    if (option) {
      const dateTime = getScheduledDateTime();
      setScheduledDate(format(dateTime, 'yyyy-MM-dd'));
      setScheduledTime(format(dateTime, 'HH:mm'));
    }
  };

  const clearSelectedRecipient = () => {
    setSelectedContact(null);
    setSelectedChat(null);
    setIsGroup(false);
  };

  const handleRecipientTypeChange = (type) => {
    setRecipientType(type);
    setPhoneNumber('');
    clearSelectedRecipient();
  };

  const handlePhoneChange = (value) => {
    setPhoneNumber(value);
    clearSelectedRecipient();
  };

  const handleContactSelect = (contact) => {
    setSelectedContact(contact);
    setSelectedChat(null);
    setPhoneNumber('');
    setIsGroup(false);
  };

  const handleChatSelect = (chat) => {
    setSelectedChat(chat);
    setSelectedContact(null);
    setPhoneNumber('');
    setIsGroup(chat.type === 'group' || chat.isGroup);
  };

  const handlePhoneSubmit = () => {
    const formattedPhone = phoneNumber.replace(/\D/g, '');
    if (formattedPhone.length >= 10) {
      setSelectedContact({ name: formattedPhone, phone: formattedPhone });
      setSelectedChat(null);
      setIsGroup(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim() && !mediaFile) return;
    if (!selectedContact && !selectedChat && !phoneNumber) return;

    const scheduledDateTime = getScheduledDateTime();
    if (scheduledDateTime <= new Date()) return;

    try {
      const selectedPhone = selectedContact?.phone || selectedContact?.number || phoneNumber;
      const selectedRecipientType = selectedChat?.type || (isGroup ? 'group' : 'contact');

      let payload;
      if (mediaFile) {
        payload = new FormData();
        payload.append('scheduledTime', scheduledDateTime.toISOString());
        payload.append('media', mediaFile);
        if (message.trim()) payload.append('message', message.trim());
        if (caption.trim()) payload.append('caption', caption.trim());
        if (viewOnce) payload.append('viewOnce', 'true');
        if (selectedChat) { payload.append('chatId', selectedChat.id); }
        else { payload.append('phoneNumber', selectedPhone); }
        payload.append('isGroup', String(isGroup));
        payload.append('recipientType', selectedRecipientType);
        payload.append('recipientName', selectedContact?.name || selectedChat?.name || selectedPhone);
      } else {
        payload = {
          phoneNumber: selectedChat ? null : selectedPhone,
          chatId: selectedChat?.id || null,
          isGroup,
          recipientType: selectedRecipientType,
          recipientName: selectedContact?.name || selectedChat?.name || selectedPhone,
          message: message.trim(),
          scheduledTime: scheduledDateTime.toISOString(),
        };
      }

      await scheduleMessage(payload);
      setMessage('');
      setSelectedContact(null);
      setSelectedChat(null);
      setPhoneNumber('');
      setQuickSchedule('');
      clearMedia();
      setShowSuccess(true);
    } catch (err) {}
  };

  const directContacts = contacts.filter(contact => contact.type === 'contact' && !contact.isGroup && !contact.isChannel);
  const groups = mergeById(
    contacts.filter(contact => contact.type === 'group' || contact.isGroup),
    chats.filter(chat => chat.type === 'group' || chat.isGroup)
  );
  const mergedChannels = mergeById(
    contacts.filter(contact => contact.type === 'channel' || contact.isChannel),
    chats.filter(chat => chat.type === 'channel' || chat.isChannel),
    channels
  );

  return (
    <div className="space-y-6">
      {showSuccess && <Toast message="Message scheduled successfully!" type="success" onClose={() => setShowSuccess(false)} />}

      <div className="bg-white rounded-xl shadow-sm p-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-6 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-whatsapp-green" />
          Schedule a Message
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Your Message</label>
            <div className="relative">
              <textarea ref={textareaRef} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder={mediaFile ? 'Add a caption (optional)...' : 'Type your message here...'} rows={4}
                className="w-full px-4 py-3 pr-20 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent resize-none" />
              <div className="absolute bottom-3 right-3 flex items-center gap-1">
                <button type="button" onClick={() => setShowEmojiPicker(v => !v)}
                  className="p-1.5 text-gray-400 hover:text-whatsapp-green rounded-lg transition-colors">
                  <Smile className="w-5 h-5" />
                </button>
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 text-gray-400 hover:text-whatsapp-green rounded-lg transition-colors">
                  <Paperclip className="w-5 h-5" />
                </button>
              </div>
              {showEmojiPicker && (
                <div ref={emojiPickerRef} className="absolute bottom-12 right-0 z-50">
                  <EmojiPicker onEmojiClick={onEmojiClick} height={380} width={320} searchDisabled={false} skinTonesDisabled />
                </div>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*,video/*,audio/*" onChange={handleMediaChange} className="hidden" />
            <p className="text-xs text-gray-400 mt-1">{message.length} characters</p>

            {mediaFile && (
              <div className="mt-3 border border-gray-200 rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700 truncate max-w-xs">{mediaFile.name}</span>
                  <button type="button" onClick={clearMedia} className="text-gray-400 hover:text-red-500 transition-colors"><X className="w-4 h-4" /></button>
                </div>
                {mediaFile.type.startsWith('image/') && <img src={mediaPreview} alt="preview" className="max-h-40 rounded-lg object-cover" />}
                {mediaFile.type.startsWith('video/') && <video src={mediaPreview} controls className="max-h-40 rounded-lg w-full" />}
                {mediaFile.type.startsWith('audio/') && <audio src={mediaPreview} controls className="w-full" />}
                <input type="text" value={caption} onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a caption..."
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
                {!mediaFile.type.startsWith('audio/') && (
                  <button type="button" onClick={() => setViewOnce(v => !v)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      viewOnce ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}>
                    <Eye className="w-4 h-4" /> View Once {viewOnce ? 'On' : 'Off'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Send To</label>
            <div className="mb-4">
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input type="tel" value={phoneNumber} onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="Enter phone number (with country code)"
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
                </div>
                <button type="button" onClick={handlePhoneSubmit}
                  className="px-4 py-3 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm font-medium transition-colors">
                  Use Number
                </button>
              </div>
            </div>

            <div className="flex gap-2 mb-4">
              <button type="button" onClick={() => handleRecipientTypeChange('contact')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${recipientType === 'contact' ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                <Users className="w-4 h-4" /> Contacts
              </button>
              <button type="button" onClick={() => handleRecipientTypeChange('group')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${recipientType === 'group' ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                <MessageSquare className="w-4 h-4" /> Groups
              </button>
              <button type="button" onClick={() => handleRecipientTypeChange('channel')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${recipientType === 'channel' ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                <Radio className="w-4 h-4" /> Channels
              </button>
            </div>

            {recipientType === 'contact' && (
              <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl">
                {directContacts.map((contact) => (
                  <button key={contact.id} type="button" onClick={() => handleContactSelect(contact)}
                    className={`w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 transition-colors ${selectedContact?.id === contact.id ? 'bg-whatsapp-green/10' : ''}`}>
                    <div className="w-10 h-10 bg-whatsapp-green/20 rounded-full flex items-center justify-center">
                      <User className="w-5 h-5 text-whatsapp-green" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-gray-800">{contact.name}</p>
                      <p className="text-sm text-gray-500">{contact.number || contact.phone}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {recipientType === 'group' && (
              <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl">
                {groups.map((chat) => (
                  <button key={chat.id} type="button" onClick={() => handleChatSelect(chat)}
                    className={`w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 transition-colors ${selectedChat?.id === chat.id ? 'bg-whatsapp-green/10' : ''}`}>
                    <div className="w-10 h-10 bg-whatsapp-green/20 rounded-full flex items-center justify-center">
                      <Users className="w-5 h-5 text-whatsapp-green" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-800">{chat.name}</p>
                      <p className="text-sm text-gray-500">{chat.unreadCount > 0 && `${chat.unreadCount} unread`}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {recipientType === 'channel' && (
              <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl">
                {mergedChannels.map((channel) => (
                  <button key={channel.id} type="button" onClick={() => !channel.isReadOnly && handleChatSelect(channel)} disabled={channel.isReadOnly}
                    className={`w-full flex items-center gap-3 p-3 text-left transition-colors ${channel.isReadOnly ? 'cursor-not-allowed opacity-60' : 'hover:bg-gray-50'} ${selectedChat?.id === channel.id ? 'bg-whatsapp-green/10' : ''}`}>
                    <div className="w-10 h-10 bg-sky-100 rounded-full flex items-center justify-center">
                      <Radio className="w-5 h-5 text-sky-700" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-gray-800 truncate">{channel.name}</p>
                        {channel.isReadOnly && <span className="px-2 py-0.5 bg-gray-100 text-gray-500 text-xs rounded-lg shrink-0">Read only</span>}
                      </div>
                      <p className="text-sm text-gray-500 truncate">{channel.description || channel.lastMessage || 'Channel'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {(selectedContact || selectedChat) && (
              <div className="mt-4 p-3 bg-whatsapp-green/10 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-whatsapp-green rounded-full flex items-center justify-center">
                    {selectedChat?.type === 'channel' || selectedChat?.isChannel ? <Radio className="w-4 h-4 text-white" /> : isGroup ? <Users className="w-4 h-4 text-white" /> : <User className="w-4 h-4 text-white" />}
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">{selectedContact?.name || selectedChat?.name}</p>
                    <p className="text-xs text-gray-500">{selectedChat?.type === 'channel' || selectedChat?.isChannel ? 'Channel' : isGroup ? 'Group' : 'Contact'}</p>
                  </div>
                </div>
                <button type="button" onClick={() => { setSelectedContact(null); setSelectedChat(null); }}
                  className="text-gray-400 hover:text-gray-600">✕</button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">When to Send</label>
            <div className="flex gap-2 mb-4">
              {[{ value: '30min', label: '30 min' }, { value: '1hour', label: '1 hour' }, { value: 'tomorrow', label: 'Tomorrow 9 AM' }].map((option) => (
                <button key={option.value} type="button" onClick={() => handleQuickSchedule(quickSchedule === option.value ? '' : option.value)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${quickSchedule === option.value ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {option.label}
                </button>
              ))}
            </div>
            <div className="flex gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input type="date" value={scheduledDate} onChange={(e) => { setScheduledDate(e.target.value); setQuickSchedule(''); }}
                    min={format(new Date(), 'yyyy-MM-dd')}
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
                </div>
              </div>
              <div className="w-32">
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input type="time" value={scheduledTime} onChange={(e) => { setScheduledTime(e.target.value); setQuickSchedule(''); }}
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
                </div>
              </div>
            </div>
            {scheduledDate && scheduledTime && (
              <p className="mt-2 text-sm text-gray-500">Will be sent: {format(getScheduledDateTime(), "EEEE, MMMM d 'at' h:mm a")}</p>
            )}
          </div>

          <button type="submit" disabled={loading || (!message.trim() && !mediaFile) || (!selectedContact && !selectedChat && !phoneNumber)}
            className={`w-full py-4 px-6 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 ${
              loading || (!message.trim() && !mediaFile) || (!selectedContact && !selectedChat && !phoneNumber) ? 'bg-gray-400 cursor-not-allowed' : 'bg-whatsapp-green hover:bg-whatsapp-dark'
            }`}>
            {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Scheduling...</> : <><Send className="w-5 h-5" /> Schedule Message</>}
          </button>
        </form>
      </div>
    </div>
  );
}
