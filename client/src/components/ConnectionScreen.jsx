import { useEffect, useState } from 'react';
import { useStore } from '../context/store';
import { Smartphone, Loader2, CheckCircle } from 'lucide-react';

export default function ConnectionScreen() {
  const { isConnected, qrCode, connecting, connect, checkStatus } = useStore();
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (connecting && !isConnected) {
      const interval = setInterval(async () => {
        await checkStatus();
        setCountdown(prev => prev >= 30 ? 0 : prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [connecting, isConnected, checkStatus]);

  useEffect(() => {
    setCountdown(0);
  }, [qrCode]);

  if (isConnected) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-10 h-10 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Connected!</h2>
          <p className="text-gray-600">Your WhatsApp is connected and ready to send scheduled messages.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <div className="bg-white rounded-2xl shadow-lg p-8">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-whatsapp-green/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Smartphone className="w-10 h-10 text-whatsapp-green" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Connect WhatsApp</h2>
          <p className="text-gray-600">Scan the QR code with your phone to link your WhatsApp account</p>
        </div>

        {qrCode ? (
          <div className="bg-white p-4 rounded-xl border-2 border-gray-100 inline-block mx-auto mb-6">
            <img src={qrCode} alt="WhatsApp QR Code" className="w-64 h-64 mx-auto" />
          </div>
        ) : (
          <div className="bg-gray-50 rounded-xl p-8 mb-6 text-center">
            {connecting ? (
              <>
                <Loader2 className="w-12 h-12 text-whatsapp-green mx-auto mb-4 animate-spin" />
                <p className="text-gray-600">Generating QR code...</p>
              </>
            ) : (
              <>
                <Smartphone className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-600">Ready to scan</p>
              </>
            )}
          </div>
        )}

        <button onClick={connect} disabled={connecting}
          className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all ${
            connecting ? 'bg-gray-400 cursor-not-allowed' : 'bg-whatsapp-green hover:bg-whatsapp-dark'
          }`}>
          {connecting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" /> Generating QR Code...
            </span>
          ) : 'Generate QR Code'}
        </button>

        <div className="mt-6 text-center text-sm text-gray-500">
          <p>1. Open WhatsApp on your phone</p>
          <p>2. Go to Settings → Linked Devices</p>
          <p>3. Tap "Link a Device"</p>
          <p>4. Scan the QR code</p>
        </div>
      </div>
    </div>
  );
}
