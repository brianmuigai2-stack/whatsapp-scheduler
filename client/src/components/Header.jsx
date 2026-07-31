import { useStore } from '../context/store';
import { MessageSquare, Wifi, WifiOff } from 'lucide-react';

export default function Header() {
  const { isConnected, disconnect } = useStore();

  return (
    <header className="bg-whatsapp-darker text-white shadow-lg">
      <div className="container mx-auto px-4 py-4 max-w-4xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-whatsapp-green p-2 rounded-lg">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold">WhatsApp Scheduler</h1>
            <p className="text-xs text-whatsapp-green/80">Schedule messages for later</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isConnected ? (
            <>
              <div className="flex items-center gap-2 text-sm text-whatsapp-green">
                <Wifi className="w-4 h-4" />
                <span>Connected</span>
              </div>
              <button onClick={disconnect} className="ml-3 px-3 py-1.5 text-sm bg-red-500 hover:bg-red-600 rounded-lg transition-colors">
                Disconnect
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 text-sm text-red-400">
              <WifiOff className="w-4 h-4" />
              <span>Disconnected</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
