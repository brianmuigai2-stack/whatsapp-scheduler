import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from './context/store';
import Header from './components/Header';
import ConnectionScreen from './components/ConnectionScreen';
import TabNavigation from './components/TabNavigation';
import ScheduleTab from './pages/ScheduleTab';
import MessagesTab from './pages/MessagesTab';
import ContactsTab from './pages/ContactsTab';
import Toast from './components/Toast';

function AppContent() {
  const { isConnected, isCheckingStatus, initialCheckStatus, checkStatus, error, clearError } = useStore();

  useEffect(() => {
    initialCheckStatus();
    const interval = setInterval(checkStatus, 5000);
    return () => clearInterval(interval);
  }, [initialCheckStatus, checkStatus]);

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
