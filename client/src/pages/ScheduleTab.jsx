import { useState, useEffect } from 'react';
import { useStore } from '../context/store';
import { format, addDays, addHours, setHours, setMinutes } from 'date-fns';
import { Send, Clock, Users, User, MessageSquare, Calendar, Loader2, Phone } from 'lucide-react';
import Toast from '../components/Toast';

export default function ScheduleTab() {
  const { contacts, chats, fetchContacts, fetchChats, scheduleMessage, loading } = useStore();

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

  useEffect(() => {
    fetchContacts();
    fetchChats();
    const now = new Date();
    setScheduledDate(format(now, 'yyyy-MM-dd'));
    setScheduledTime(format(setMinutes(setHours(now, now.getHours() + 1), 0), 'HH:mm'));
  }, []);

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
    setIsGroup(true);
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
    if (!message.trim() || (!selectedContact && !selectedChat && !phoneNumber)) return;

    const scheduledDateTime = getScheduledDateTime();
    if (scheduledDateTime <= new Date()) return;

    try {
      await scheduleMessage({
        phoneNumber: selectedContact?.phone || phoneNumber,
        chatId: selectedChat?.id || null,
        isGroup,
        message: message.trim(),
        scheduledTime: scheduledDateTime.toISOString()
      });
      setMessage('');
      setSelectedContact(null);
      setSelectedChat(null);
      setPhoneNumber('');
      setQuickSchedule('');
      setShowSuccess(true);
    } catch (err) {}
  };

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
            <textarea value={message} onChange={(e) => setMessage(e.target.value)}
              placeholder="Type your message here..." rows={4}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent resize-none" />
            <p className="text-xs text-gray-400 mt-1">{message.length} characters</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Send To</label>
            <div className="mb-4">
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)}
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
              <button type="button" onClick={() => setRecipientType('contact')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${recipientType === 'contact' ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                <Users className="w-4 h-4" /> Contacts
              </button>
              <button type="button" onClick={() => setRecipientType('chat')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${recipientType === 'chat' ? 'bg-whatsapp-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                <MessageSquare className="w-4 h-4" /> Groups
              </button>
            </div>

            {recipientType === 'contact' && (
              <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl">
                {contacts.filter(c => !c.isGroup).map((contact) => (
                  <button key={contact.id} type="button" onClick={() => handleContactSelect(contact)}
                    className={`w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 transition-colors ${selectedContact?.id === contact.id ? 'bg-whatsapp-green/10' : ''}`}>
                    <div className="w-10 h-10 bg-whatsapp-green/20 rounded-full flex items-center justify-center">
                      <User className="w-5 h-5 text-whatsapp-green" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-800">{contact.name}</p>
                      <p className="text-sm text-gray-500">{contact.number}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {recipientType === 'chat' && (
              <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl">
                {chats.filter(c => c.isGroup).map((chat) => (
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

            {(selectedContact || selectedChat) && (
              <div className="mt-4 p-3 bg-whatsapp-green/10 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-whatsapp-green rounded-full flex items-center justify-center">
                    {isGroup ? <Users className="w-4 h-4 text-white" /> : <User className="w-4 h-4 text-white" />}
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">{selectedContact?.name || selectedChat?.name}</p>
                    <p className="text-xs text-gray-500">{isGroup ? 'Group' : 'Contact'}</p>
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

          <button type="submit" disabled={loading || !message.trim() || (!selectedContact && !selectedChat && !phoneNumber)}
            className={`w-full py-4 px-6 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 ${
              loading || !message.trim() || (!selectedContact && !selectedChat && !phoneNumber) ? 'bg-gray-400 cursor-not-allowed' : 'bg-whatsapp-green hover:bg-whatsapp-dark'
            }`}>
            {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Scheduling...</> : <><Send className="w-5 h-5" /> Schedule Message</>}
          </button>
        </form>
      </div>
    </div>
  );
}
