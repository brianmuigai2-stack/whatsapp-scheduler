import { useEffect } from 'react';
import { useStore } from './context/store';
import Header from './components/Header';
import ConnectionScreen from './components/ConnectionScreen';
import TabNavigation from './components/TabNavigation';
import ScheduleTab from './pages/ScheduleTab';
import MessagesTab from './pages/MessagesTab';
import ContactsTab from './pages/ContactsTab';
import Toast from './components/Toast';

function App() {
  const { isConnected, checkStatus, error, clearError, activeTab } = useStore();

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-gray-100">
      <Header />
      {!isConnected ? (
        <ConnectionScreen />
      ) : (
        <>
          <TabNavigation />
          <main className="container mx-auto px-4 py-6 max-w-4xl">
            {activeTab === 'schedule' && <ScheduleTab />}
            {activeTab === 'messages' && <MessagesTab />}
            {activeTab === 'contacts' && <ContactsTab />}
          </main>
        </>
      )}
      {error && <Toast message={error} type="error" onClose={clearError} />}
    </div>
  );
}

export default App;
