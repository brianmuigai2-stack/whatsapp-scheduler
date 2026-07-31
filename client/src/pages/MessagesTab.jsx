import { useEffect, useState } from 'react';
import { useStore } from '../context/store';
import { format, formatDistanceToNow, isPast } from 'date-fns';
import { Clock, CheckCircle, XCircle, Trash2, X, Loader2, MessageSquare, AlertCircle, Radio, Users, User } from 'lucide-react';
import Toast from '../components/Toast';

const statusConfig = {
  pending: { icon: Clock, color: 'text-yellow-500', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-200', label: 'Pending' },
  sent: { icon: CheckCircle, color: 'text-green-500', bgColor: 'bg-green-50', borderColor: 'border-green-200', label: 'Sent' },
  failed: { icon: XCircle, color: 'text-red-500', bgColor: 'bg-red-50', borderColor: 'border-red-200', label: 'Failed' },
  cancelled: { icon: XCircle, color: 'text-gray-400', bgColor: 'bg-gray-50', borderColor: 'border-gray-200', label: 'Cancelled' }
};

const recipientConfig = {
  contact: { label: 'Contact', Icon: User },
  group: { label: 'Group', Icon: Users },
  channel: { label: 'Channel', Icon: Radio },
  chat: { label: 'Chat', Icon: MessageSquare }
};

export default function MessagesTab() {
  const { messages, fetchMessages, cancelMessage, deleteMessage } = useStore();
  const [filter, setFilter] = useState('all');
  const [actionLoading, setActionLoading] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 10000);
    return () => clearInterval(interval);
  }, []);

  const filteredMessages = messages.filter(msg => filter === 'all' || msg.status === filter);

  const handleCancel = async (id) => {
    setActionLoading(id);
    try {
      await cancelMessage(id);
      setToast({ message: 'Message cancelled', type: 'success' });
    } catch (err) { setToast({ message: err.message, type: 'error' }); }
    setActionLoading(null);
  };

  const handleDelete = async (id) => {
    setActionLoading(id);
    try {
      await deleteMessage(id);
      setToast({ message: 'Message deleted', type: 'success' });
    } catch (err) { setToast({ message: err.message, type: 'error' }); }
    setActionLoading(null);
  };

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="grid grid-cols-3 gap-4">
        {['pending', 'sent', 'failed'].map((status) => {
          const count = messages.filter(m => m.status === status).length;
          const colors = { pending: 'bg-yellow-50 text-yellow-600', sent: 'bg-green-50 text-green-600', failed: 'bg-red-50 text-red-600' };
          return (
            <button key={status} onClick={() => setFilter(filter === status ? 'all' : status)}
              className={`bg-white rounded-xl shadow-sm p-4 text-left ${filter === status ? 'ring-2 ring-whatsapp-green' : ''}`}>
              <p className="text-sm text-gray-500 capitalize">{status}</p>
              <p className={`text-2xl font-bold ${colors[status]}`}>{count}</p>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl shadow-sm p-2 flex gap-1">
        {['all', 'pending', 'sent', 'failed', 'cancelled'].map((status) => (
          <button key={status} onClick={() => setFilter(status)}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors capitalize ${filter === status ? 'bg-whatsapp-green text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {status}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filteredMessages.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm p-12 text-center">
            <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No messages found</p>
          </div>
        ) : filteredMessages.map((message) => {
          const config = statusConfig[message.status];
          const Icon = config.icon;
          const isPending = message.status === 'pending';
          const scheduledDate = new Date(message.scheduled_time);
          const isPastDue = isPast(scheduledDate) && isPending;
          const recipientType = message.recipient_type || (message.is_group ? 'group' : message.chat_id ? 'chat' : 'contact');
          const recipient = recipientConfig[recipientType] || recipientConfig.chat;
          const RecipientIcon = recipient.Icon;
          const recipientName = message.recipient_name || message.phone_number || message.chat_id || 'Unknown';

          return (
            <div key={message.id} className={`bg-white rounded-xl shadow-sm border-l-4 ${config.borderColor} overflow-hidden`}>
              <div className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${config.bgColor}`}>
                      <Icon className={`w-5 h-5 ${config.color}`} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-800 flex items-center gap-2">
                        <RecipientIcon className="w-4 h-4 text-gray-400" />
                        {recipient.label}: {recipientName}
                      </p>
                      <p className="text-sm text-gray-500">{format(scheduledDate, "MMM d, yyyy 'at' h:mm a")}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isPastDue && <span className="px-2 py-1 bg-orange-100 text-orange-600 text-xs rounded-lg flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Past due</span>}
                    <span className={`px-2 py-1 ${config.bgColor} ${config.color} text-xs rounded-lg font-medium`}>{config.label}</span>
                  </div>
                </div>
                <p className="text-gray-700 bg-gray-50 rounded-lg p-3 mb-3">{message.message}</p>
                {message.error_message && <p className="text-sm text-red-500 mb-3 flex items-center gap-1"><AlertCircle className="w-4 h-4" />{message.error_message}</p>}
                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                  <p className="text-xs text-gray-400">Created {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}</p>
                  {isPending && (
                    <div className="flex gap-2">
                      <button onClick={() => handleCancel(message.id)} disabled={actionLoading === message.id}
                        className="px-3 py-1.5 text-sm text-orange-600 hover:bg-orange-50 rounded-lg transition-colors flex items-center gap-1">
                        {actionLoading === message.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Cancel
                      </button>
                      <button onClick={() => handleDelete(message.id)} disabled={actionLoading === message.id}
                        className="px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-1">
                        <Trash2 className="w-4 h-4" /> Delete
                      </button>
                    </div>
                  )}
                  {!isPending && <button onClick={() => handleDelete(message.id)} className="px-3 py-1.5 text-sm text-gray-500 hover:bg-gray-100 rounded-lg transition-colors flex items-center gap-1"><Trash2 className="w-4 h-4" /> Remove</button>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
