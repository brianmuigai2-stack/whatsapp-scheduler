import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/store';
import { Users, RefreshCw, User, MessageSquare, Search, Radio } from 'lucide-react';
import Toast from '../components/Toast';

const sectionConfig = {
  contacts: {
    title: 'Contacts',
    empty: 'No contacts found',
    Icon: User,
    accent: 'bg-whatsapp-green/15 text-whatsapp-green'
  },
  groups: {
    title: 'Groups',
    empty: 'No groups found',
    Icon: Users,
    accent: 'bg-emerald-100 text-emerald-700'
  },
  channels: {
    title: 'Channels',
    empty: 'No channels found',
    Icon: Radio,
    accent: 'bg-sky-100 text-sky-700'
  }
};

function matchesSearch(item, query) {
  const value = query.trim().toLowerCase();
  if (!value) return true;
  return [item.name, item.number, item.phone, item.description, item.lastMessage]
    .filter(Boolean)
    .some(field => String(field).toLowerCase().includes(value));
}

function mergeById(...lists) {
  const map = new Map();
  lists.flat().forEach(item => {
    if (item?.id) map.set(item.id, { ...map.get(item.id), ...item });
  });
  return Array.from(map.values());
}

function DirectorySection({ type, items }) {
  const config = sectionConfig[type];
  const Icon = config.Icon;

  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 border-b border-gray-100 flex items-center justify-between">
        <h3 className="font-semibold text-gray-800 flex items-center gap-2">
          <Icon className="w-5 h-5 text-whatsapp-green" />
          {config.title}
        </h3>
        <span className="text-sm text-gray-500">{items.length}</span>
      </div>
      <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto scrollbar-thin">
        {items.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <Icon className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p>{config.empty}</p>
          </div>
        ) : items.map((item) => (
          <div key={item.id} className="p-4 hover:bg-gray-50 transition-colors">
            <div className="flex items-start gap-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${config.accent}`}>
                <Icon className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-800 truncate">{item.name || 'Unknown'}</p>
                    <p className="text-sm text-gray-500 truncate">
                      {item.number || item.phone || item.description || item.id}
                    </p>
                  </div>
                  {type === 'channels' && item.isReadOnly && (
                    <span className="px-2 py-1 bg-gray-100 text-gray-500 text-xs rounded-lg shrink-0">Read only</span>
                  )}
                </div>
                {item.lastMessage && (
                  <p className="text-sm text-gray-500 mt-2 line-clamp-2">{item.lastMessage}</p>
                )}
                {type !== 'contacts' && (
                  <p className="text-xs text-gray-400 mt-2">
                    {item.unreadCount > 0 ? `${item.unreadCount} unread` : 'No unread messages'}
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ContactsTab() {
  const { contacts, chats, channels, fetchContacts, fetchChats, fetchChannels, isConnected } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (isConnected) {
      fetchContacts();
      fetchChats();
      fetchChannels();
    }
  }, [isConnected]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchContacts(), fetchChats(), fetchChannels()]);
      setToast({ message: 'Directory refreshed', type: 'success' });
    } catch (err) {
      setToast({ message: 'Failed to refresh directory', type: 'error' });
    }
    setLoading(false);
  };

  const directory = useMemo(() => {
    const directContacts = contacts
      .filter(contact => contact.type === 'contact' && !contact.isGroup && !contact.isChannel)
      .filter(contact => matchesSearch(contact, searchQuery));
    const groups = mergeById(
      contacts.filter(contact => contact.type === 'group' || contact.isGroup),
      chats.filter(chat => chat.type === 'group' || chat.isGroup)
    ).filter(group => matchesSearch(group, searchQuery));
    const mergedChannels = mergeById(
      contacts.filter(contact => contact.type === 'channel' || contact.isChannel),
      chats.filter(chat => chat.type === 'channel' || chat.isChannel),
      channels
    ).filter(channel => matchesSearch(channel, searchQuery));

    return {
      contacts: directContacts,
      groups,
      channels: mergedChannels
    };
  }, [contacts, chats, channels, searchQuery]);

  const total = directory.contacts.length + directory.groups.length + directory.channels.length;

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">WhatsApp Directory</h2>
          <p className="text-sm text-gray-500">
            {directory.contacts.length} contacts, {directory.groups.length} groups, {directory.channels.length} channels
          </p>
        </div>
        <button onClick={handleRefresh} disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-whatsapp-green text-white rounded-lg hover:bg-whatsapp-dark transition-colors disabled:opacity-70">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Contacts', count: directory.contacts.length, Icon: User },
          { label: 'Groups', count: directory.groups.length, Icon: Users },
          { label: 'Channels', count: directory.channels.length, Icon: Radio }
        ].map(({ label, count, Icon }) => (
          <div key={label} className="bg-white rounded-xl shadow-sm p-4">
            <div className="flex items-center gap-2 text-gray-500">
              <Icon className="w-4 h-4" />
              <p className="text-sm">{label}</p>
            </div>
            <p className="text-2xl font-bold text-gray-800 mt-2">{count}</p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search contacts, groups, and channels..."
          className="w-full pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent" />
      </div>

      {total === 0 && searchQuery ? (
        <div className="bg-white rounded-xl shadow-sm p-10 text-center text-gray-500">
          <MessageSquare className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>No matches for "{searchQuery}"</p>
        </div>
      ) : (
        <div className="grid gap-6">
          <DirectorySection type="contacts" items={directory.contacts} />
          <DirectorySection type="groups" items={directory.groups} />
          <DirectorySection type="channels" items={directory.channels} />
        </div>
      )}
    </div>
  );
}
