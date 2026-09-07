import { useEffect, useState } from 'react';
import { useStore } from '../context/store';
import { Smartphone, Loader2, CheckCircle, Phone } from 'lucide-react';

export default function ConnectionScreen() {
  const { isConnected, qrCode, connecting, phoneLoginState, phoneError, connect, checkStatus, phoneLogin, verifyPhoneCode, resetPhoneLogin } = useStore();
  const [countdown, setCountdown] = useState(0);
  const [showPhoneInput, setShowPhoneInput] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verifyCode, setVerifyCode] = useState('');

  useEffect(() => {
    if (connecting && !isConnected && phoneLoginState === 'idle') {
      const interval = setInterval(async () => {
        await checkStatus();
        setCountdown(prev => prev >= 30 ? 0 : prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [connecting, isConnected, checkStatus, phoneLoginState]);

  useEffect(() => {
    setCountdown(0);
  }, [qrCode]);

  useEffect(() => {
    if (phoneLoginState === 'idle' && !showPhoneInput) {
      setVerifyCode('');
    }
  }, [phoneLoginState, showPhoneInput]);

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

  if (showPhoneInput || phoneLoginState === 'entering_phone') {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-whatsapp-green/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Phone className="w-10 h-10 text-whatsapp-green" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Enter Phone Number</h2>
            <p className="text-gray-600">Enter your phone number to link WhatsApp without scanning a QR code.</p>
          </div>

          {phoneError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm">
              {phoneError}
            </div>
          )}

          {phoneLoginState === 'entering_phone' && (
            <div className="bg-whatsapp-green/10 rounded-xl p-4 text-center mb-4">
              <Loader2 className="w-6 h-6 text-whatsapp-green mx-auto mb-2 animate-spin" />
              <p className="text-sm text-gray-600">Switching to phone login on WhatsApp Web...</p>
            </div>
          )}

          <form onSubmit={async (e) => {
            e.preventDefault();
            const cleanPhone = phoneNumber.replace(/[^\d]/g, '');
            if (cleanPhone.length < 8) return;
            try {
              await phoneLogin(cleanPhone);
            } catch (err) {}
          }} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+1 555 123 4567"
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent"
                  autoFocus
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">Include country code (e.g. +1 for US)</p>
            </div>

            <button
              type="submit"
              disabled={phoneNumber.replace(/[^\d]/g, '').length < 8 || phoneLoginState === 'entering_phone'}
              className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all ${
                phoneNumber.replace(/[^\d]/g, '').length < 8 || phoneLoginState === 'entering_phone'
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-whatsapp-green hover:bg-whatsapp-dark'
              }`}
            >
              {phoneLoginState === 'entering_phone' ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin" /> Processing...
                </span>
              ) : 'Send Code to Phone'}
            </button>
          </form>

          <button
            onClick={() => { setShowPhoneInput(false); setPhoneNumber(''); resetPhoneLogin(); }}
            className="mt-6 w-full text-center text-sm text-gray-500 hover:text-gray-700"
          >
            ← Use QR code instead
          </button>
        </div>
      </div>
    );
  }

  if (phoneLoginState === 'waiting_for_code') {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-whatsapp-green/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Phone className="w-10 h-10 text-whatsapp-green" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Enter Verification Code</h2>
            <p className="text-gray-600">WhatsApp sent a 6-digit code to your phone. Enter it below to link your device.</p>
          </div>

          {phoneError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm">
              {phoneError}
            </div>
          )}

          <form onSubmit={async (e) => {
            e.preventDefault();
            if (verifyCode.length < 4) return;
            try {
              await verifyPhoneCode(verifyCode);
            } catch (err) {}
          }} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Verification Code</label>
              <input
                type="number"
                inputMode="numeric"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.slice(0, 6))}
                placeholder="Enter the 6-digit code"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent text-center text-2xl tracking-widest"
                autoFocus
              />
            </div>

            <button
              type="submit"
              disabled={verifyCode.length < 4 || phoneLoginState === 'verifying'}
              className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all ${
                verifyCode.length < 4 || phoneLoginState === 'verifying'
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-whatsapp-green hover:bg-whatsapp-dark'
              }`}
            >
              {phoneLoginState === 'verifying' ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin" /> Verifying...
                </span>
              ) : 'Verify &amp; Connect'}
            </button>
          </form>

          <button
            onClick={() => { resetPhoneLogin(); setVerifyCode(''); setPhoneNumber(''); }}
            className="mt-6 w-full text-center text-sm text-gray-500 hover:text-gray-700"
          >
            ← Use QR code instead
          </button>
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

        <div className="mt-6 pt-6 border-t border-gray-100 text-center">
          <button
            onClick={() => setShowPhoneInput(true)}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            Use phone number instead
          </button>
        </div>

        {phoneError && phoneLoginState === 'idle' && !showPhoneInput && (
          <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
            {phoneError}
          </div>
        )}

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
