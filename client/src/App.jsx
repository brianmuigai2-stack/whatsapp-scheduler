import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from './context/store';
import Header from './components/Header';
import ConnectionScreen from './components/ConnectionScreen';
import TabNavigation from './components/TabNavigation';
import ScheduleTab from './pages/ScheduleTab';
import MessagesTab from './pages/MessagesTab';
import ContactsTab from './pages/ContactsTab';
import StatusTab from './pages/StatusTab';
import Toast from './components/Toast';

function AppContent() {
  const { isConnected, isCheckingStatus, initialCheckStatus, checkStatus, error, clearError, setState } = useStore();

  useEffect(() => {
    let interval;
    initialCheckStatus().finally(() => {
      interval = setInterval(checkStatus, 5000);
    });
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userId = token ? JSON.parse(atob(token.split('.')[1])).id : '';
    const eventSource = new EventSource(`/api/events${userId ? `?userId=${userId}` : ''}`);

    eventSource.addEventListener('whatsapp:disconnected', () => {
      useStore.getState().setState({
        isConnected: false,
        qrCode: null,
        connecting: false,
        phoneLoginState: 'idle',
        phoneNumber: null,
        pairingCode: null,
        codeLength: 0,
        codeExpiresAt: null,
        cooldownMs: 0,
        phoneError: null,
        contacts: [],
        chats: [],
        channels: [],
      });
    });

    eventSource.addEventListener('whatsapp:connected', () => {
      useStore.getState().setState({
        isConnected: true,
        connecting: false,
        phoneLoginState: 'connected',
        phoneError: null,
      });
      useStore.getState().initialCheckStatus();
    });

    eventSource.addEventListener('whatsapp:code_sent', (e) => {
      const data = JSON.parse(e.data);
      useStore.getState().setState({
        phoneLoginState: 'code_sent',
        pairingCode: data.code || null,
        codeLength: data.codeLength || 0,
        cooldownMs: data.cooldownMs || 0,
      });
    });

    eventSource.addEventListener('whatsapp:phone_login_failed', (e) => {
      const data = JSON.parse(e.data);
      useStore.getState().setState({
        phoneLoginState: 'failed',
        phoneError: data.error || 'Phone login failed',
      });
    });

    eventSource.onerror = () => {
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, []);

  if (isCheckingStatus) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-whatsapp-green border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600 text-lg">Checking session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <Header />
      {!isConnected ? (
        <ConnectionScreen />
      ) : (
        <>
          <TabNavigation />
          <main className="container mx-auto px-4 py-6 max-w-4xl">
            <Routes>
              <Route path="/" element={<Navigate to="/schedule" replace />} />
              <Route path="/schedule" element={<ScheduleTab />} />
              <Route path="/status" element={<StatusTab />} />
              <Route path="/messages" element={<MessagesTab />} />
              <Route path="/contacts" element={<ContactsTab />} />
              <Route path="*" element={<Navigate to="/schedule" replace />} />
            </Routes>
          </main>
        </>
      )}
      {error && <Toast message={error} type="error" onClose={clearError} />}
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
