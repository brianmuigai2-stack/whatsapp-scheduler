import { useStore } from '../context/store';
import { Calendar, List, Users } from 'lucide-react';

const tabs = [
  { id: 'schedule', label: 'Schedule', icon: Calendar },
  { id: 'messages', label: 'Messages', icon: List },
  { id: 'contacts', label: 'Contacts', icon: Users },
];

export default function TabNavigation() {
  const { activeTab, setActiveTab } = useStore();

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-10">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="flex gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 font-medium transition-colors relative ${
                  isActive ? 'text-whatsapp-green' : 'text-gray-500 hover:text-gray-700'
                }`}>
                <Icon className="w-5 h-5" />
                <span>{tab.label}</span>
                {isActive && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-whatsapp-green" />}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
