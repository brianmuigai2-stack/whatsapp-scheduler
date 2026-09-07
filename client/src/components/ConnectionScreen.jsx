import { useEffect, useState, useRef } from 'react';
import { useStore } from '../context/store';
import { Smartphone, Loader2, CheckCircle, Phone, RefreshCw, ArrowLeft } from 'lucide-react';

function formatPhoneDisplay(phoneNumber) {
  if (!phoneNumber) return '';
  const s = String(phoneNumber);
  if (s.length <= 4) return s;
  return s.replace(/(\d{3})(?=\d)/g, '$1 ');
}

function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm">
      {message}
    </div>
  );
}

export default function ConnectionScreen() {
  const {
    isConnected,
    qrCode,
    connecting,
    phoneLoginState,
    phoneNumber,
    pairingCode,
    codeLength,
    cooldownMs,
    phoneError,
    connect,
    checkStatus,
    phoneLogin,
    resendPhoneCode,
    changeNumber,
  } = useStore();

  const [showPhoneInput, setShowPhoneInput] = useState(false);
  const [phoneNumberInput, setPhoneNumberInput] = useState('');
  const [phoneSubmitting, setPhoneSubmitting] = useState(false);
  const [resendSubmitting, setResendSubmitting] = useState(false);
  const [localCooldown, setLocalCooldown] = useState(0);
  const cooldownTimerRef = useRef(null);

  useEffect(() => {
    if (showPhoneInput && phoneLoginState === 'idle') {
      // fine
    }
  }, [showPhoneInput, phoneLoginState]);

  useEffect(() => {
    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    if (cooldownMs && cooldownMs > 0) {
      setLocalCooldown(Math.ceil(cooldownMs / 1000));
      cooldownTimerRef.current = setInterval(() => {
        setLocalCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setLocalCooldown(0);
    }
    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, [cooldownMs]);

  useEffect(() => {
    if (isConnected) return;
    if (phoneLoginState === 'code_sent' || phoneLoginState === 'waiting_for_code' || phoneLoginState === 'verifying') {
      const interval = setInterval(async () => {
        await checkStatus();
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isConnected, phoneLoginState, checkStatus]);

  useEffect(() => {
    if (connecting && !isConnected && phoneLoginState === 'idle') {
      const interval = setInterval(async () => {
        await checkStatus();
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [connecting, isConnected, phoneLoginState, checkStatus]);

  if (isConnected || phoneLoginState === 'connected') {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-10 h-10 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">WhatsApp Connected</h2>
          <p className="text-gray-600">Your WhatsApp account is now connected.</p>
        </div>
      </div>
    );
  }

  if (
    ['requesting_code', 'code_sent', 'waiting_for_code', 'verifying', 'failed'].includes(phoneLoginState)
    && (pairingCode || phoneLoginState === 'requesting_code' || phoneLoginState === 'verifying')
  ) {
    return (
      <PhoneCodeScreen
        phoneNumber={phoneNumber}
        phoneLoginState={phoneLoginState}
        pairingCode={pairingCode}
        codeLength={codeLength || 8}
        cooldownMs={localCooldown}
        phoneError={phoneError}
        resendSubmitting={resendSubmitting}
        phoneSubmitting={phoneSubmitting}
        onResend={async () => {
          setResendSubmitting(true);
          try {
            await resendPhoneCode();
          } catch (e) {}
          setResendSubmitting(false);
        }}
        onChangeNumber={async () => {
          await changeNumber();
          setPhoneNumberInput('');
        }}
      />
    );
  }

  if (showPhoneInput || phoneLoginState === 'requesting_code' || phoneLoginState === 'entering_phone') {
    return (
      <PhoneEntryScreen
        phoneNumberInput={phoneNumberInput}
        setPhoneNumberInput={setPhoneNumberInput}
        phoneSubmitting={phoneSubmitting || phoneLoginState === 'requesting_code'}
        phoneLoginState={phoneLoginState}
        phoneError={phoneError}
        onCancel={async () => {
          if (phoneLoginState !== 'idle') await changeNumber();
          setShowPhoneInput(false);
          setPhoneNumberInput('');
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          const cleaned = phoneNumberInput.replace(/[^\d]/g, '');
          if (cleaned.length < 8 || cleaned.length > 15) return;
          setPhoneSubmitting(true);
          try {
            await phoneLogin(cleaned);
          } catch (err) {}
          setPhoneSubmitting(false);
        }}
      />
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

function PhoneEntryScreen({
  phoneNumberInput,
  setPhoneNumberInput,
  phoneSubmitting,
  phoneLoginState,
  phoneError,
  onCancel,
  onSubmit,
}) {
  const cleaned = phoneNumberInput.replace(/[^\d]/g, '');
  const valid = cleaned.length >= 8 && cleaned.length <= 15;
  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <div className="bg-white rounded-2xl shadow-lg p-8">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-whatsapp-green/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Phone className="w-10 h-10 text-whatsapp-green" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Connect WhatsApp with Phone Number</h2>
          <p className="text-gray-600">Enter your phone number to receive a pairing code.</p>
        </div>

        <ErrorBanner message={phoneError} />

        {phoneLoginState === 'requesting_code' && (
          <div className="bg-whatsapp-green/10 rounded-xl p-4 text-center mb-4">
            <Loader2 className="w-6 h-6 text-whatsapp-green mx-auto mb-2 animate-spin" />
            <p className="text-sm text-gray-700">Requesting verification code from WhatsApp...</p>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Phone number</label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="tel"
                value={phoneNumberInput}
                onChange={(e) => setPhoneNumberInput(e.target.value)}
                placeholder="+254XXXXXXXXX"
                className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-whatsapp-green focus:border-transparent"
                autoFocus
                inputMode="tel"
                disabled={phoneSubmitting}
              />
            </div>
            <p className="text-xs text-gray-400 mt-1">Include country code, e.g. +254 for Kenya.</p>
            {phoneNumberInput && !valid && (
              <p className="text-xs text-red-500 mt-1">Phone number must be between 8 and 15 digits.</p>
            )}
          </div>

          <button
            type="submit"
            disabled={!valid || phoneSubmitting}
            className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all ${
              !valid || phoneSubmitting ? 'bg-gray-400 cursor-not-allowed' : 'bg-whatsapp-green hover:bg-whatsapp-dark'
            }`}
          >
            {phoneSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin" /> Requesting code...
              </span>
            ) : 'Continue'}
          </button>
        </form>

        <button
          onClick={onCancel}
          disabled={phoneSubmitting}
          className="mt-6 w-full text-center text-sm text-gray-500 hover:text-gray-700 inline-flex items-center justify-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> Use QR code instead
        </button>
      </div>
    </div>
  );
}

function PhoneCodeScreen({
  phoneNumber,
  phoneLoginState,
  pairingCode,
  codeLength,
  cooldownMs,
  phoneError,
  resendSubmitting,
  onResend,
  onChangeNumber,
}) {
  const statusLine = (() => {
    switch (phoneLoginState) {
      case 'requesting_code': return 'Requesting verification code...';
      case 'verifying': return 'Verifying...';
      case 'failed': return 'Unable to verify this number. Please try again.';
      case 'connected': return 'Connected successfully!';
      default: return 'Enter this code in WhatsApp on your phone to finish linking.';
    }
  })();

  const showSpinner = phoneLoginState === 'code_sent' || phoneLoginState === 'verifying' || phoneLoginState === 'requesting_code';

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <div className="bg-white rounded-2xl shadow-lg p-8">
        <div className="text-center mb-6">
          <div className="w-20 h-20 bg-whatsapp-green/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Phone className="w-10 h-10 text-whatsapp-green" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Enter verification code</h2>
          <p className="text-gray-600 text-sm">We sent a code to:</p>
          <p className="text-gray-800 font-medium text-lg mt-1">+{phoneNumber || ''}</p>
        </div>

        <ErrorBanner message={phoneError} />

        <div className="bg-gray-50 rounded-xl p-6 mb-6 text-center">
          {phoneLoginState === 'requesting_code' && !pairingCode ? (
            <>
              <Loader2 className="w-6 h-6 text-whatsapp-green mx-auto mb-2 animate-spin" />
              <p className="text-sm text-gray-600">{statusLine}</p>
            </>
          ) : pairingCode ? (
            <>
              <p className="text-xs uppercase tracking-widest text-gray-500 mb-2">Pairing code</p>
              <div className="text-3xl font-mono font-bold tracking-widest text-gray-800 select-all">
                {pairingCode}
              </div>
              <p className="text-xs text-gray-400 mt-2">{codeLength || pairingCode.length} characters</p>
            </>
          ) : (
            <p className="text-sm text-gray-600">{statusLine}</p>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 text-whatsapp-green text-sm mb-6">
          {(phoneLoginState === 'code_sent' || phoneLoginState === 'waiting_for_code') && pairingCode && (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="font-medium">{statusLine}</span>
            </>
          )}
          {phoneLoginState === 'verifying' && (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="font-medium">Verifying...</span>
            </>
          )}
        </div>

        <div className="space-y-2">
          <button
            onClick={onResend}
            disabled={cooldownMs > 0 || resendSubmitting || phoneLoginState === 'requesting_code'}
            className={`w-full py-3 px-6 rounded-xl font-semibold transition-all inline-flex items-center justify-center gap-2 ${
              cooldownMs > 0 || resendSubmitting
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : 'bg-whatsapp-green/10 text-whatsapp-green hover:bg-whatsapp-green/20'
            }`}
          >
            {resendSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Resending...
              </>
            ) : cooldownMs > 0 ? (
              `Resend code in ${cooldownMs}s`
            ) : (
              <>
                <RefreshCw className="w-4 h-4" /> Resend Code
              </>
            )}
          </button>

          <button
            onClick={onChangeNumber}
            disabled={resendSubmitting}
            className="w-full py-3 px-6 rounded-xl font-medium text-gray-600 hover:bg-gray-100 transition-all"
          >
            Change Number
          </button>
        </div>

        <div className="mt-6 text-center text-xs text-gray-500">
          <p>1. Open WhatsApp on your phone</p>
          <p>2. Go to Settings → Linked Devices → Link a Device</p>
          <p>3. Choose "Link with phone number instead"</p>
          <p>4. Enter the pairing code shown above</p>
        </div>
      </div>
    </div>
  );
}