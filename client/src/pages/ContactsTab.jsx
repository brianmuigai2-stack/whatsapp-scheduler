import { useEffect, useState } from 'react';
import { useStore } from '../context/store';
import { Users, RefreshCw, User, MessageSquare, Search, Loader2 } from 'lucide-react';
import Toast from '../components/Toast';

export default function ContactsTab() {
  const { contacts, chats, fetchContacts, fetchChats, isConnected } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (isConnected) { fetchContacts(); fetchChats(); }
  }, [isConnected]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchContacts(), fetchChats()]);
      setToast({ message: 'Contacts refreshed', type: 'success' });
    } catch (err) { setToast({ message: 'Failed to refresh contacts', type: 'error' }); }
    setLoading(false);
  };

  const filteredContacts = contacts.filter(c => c.name?.toLowerCase().includes(searchQuery.toLowerCase()) || c.number?.includes(searchQuery));
  const filteredChats = chats.filter(c => c.name?.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Contacts & Groups</h2>
          <p className="text-sm text-gray-500">{filteredContacts.length} contacts, {filteredChats.filter(c => c.isGroup).length} groups</p>
        </div>
        <button onClick={handleRefresh} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-whatsapp-green text-white rounded-lg hover:bg-whatsapp-dark transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search contacts and groups..."
          className="w-full pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2"><Users className="w-5 h-5 text-whatsapp-green" /> Contacts ({filteredContacts.length})</h3>
        </div>
        <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto scrollbar-thin">
          {filteredContacts.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <User className="w-10 h-10 mx-auto mb-3 text-gray-300" />
              <p>No contacts found</p>
            </div>
          ) : filteredContacts.map((contact) => (
            <div key={contact.id} className="p-4 hover:bg-gray-50 transition-colors">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-whatsapp-green/20 rounded-full flex items-center justify-center">
                  <User className="w-6 h-6 text-whatsapp-green" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-800">{contact.name || 'Unknown'}</p>
                  <p className="text-sm text-gray-500">{contact.number || contact.phone}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2"><MessageSquare className="w-5 h-5 text-whatsapp-green" /> Groups ({filteredChats.filter(c => c.isGroup).length})</h3>
        </div>
        <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto scrollbar-thin">
          {filteredChats.filter(c => c.isGroup).length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <MessageSquare className="w-10 h-10 mx-auto mb-3 text-gray-300" />
              <p>No groups found</p>
            </div>
          ) : filteredChats.filter(c => c.isGroup).map((chat) => (
            <div key={chat.id} className="p-4 hover:bg-gray-50 transition-colors">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-whatsapp-green/20 rounded-full flex items-center justify-center">
                  <Users className="w-6 h-6 text-whatsapp-green" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-800">{chat.name}</p>
                  <p className="text-sm text-gray-500">{chat.unreadCount > 0 ? <span className="text-whatsapp-green">{chat.unreadCount} unread messages</span> : 'No unread messages'}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
