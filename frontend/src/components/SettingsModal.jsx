import React, { useState, useEffect } from 'react';
import { X, Key, ShieldCheck, CheckCircle2, Save, ExternalLink, Cpu, HardDrive, Globe, Zap } from 'lucide-react';
import { fetchApiKeysStatus, saveApiKeys } from '../services/api';
import { getDeviceHardwareInfo } from '../services/clientEngine';
import { useModalA11y, backdropClose } from './useModalA11y';

export default function SettingsModal({ isOpen, onClose }) {
  const [dfsLogin, setDfsLogin] = useState('');
  const [dfsPassword, setDfsPassword] = useState('');
  const [ahrefsKey, setAhrefsKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [configuredLoginHint, setConfiguredLoginHint] = useState('');
  const [hardwareInfo, setHardwareInfo] = useState(null);

  useModalA11y(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setMessage(null);
      setMessageIsError(false);
      loadKeys();
      setHardwareInfo(getDeviceHardwareInfo());
    }
  }, [isOpen]);

  const loadKeys = async () => {
    try {
      const res = await fetchApiKeysStatus();
      if (res.dataforseo_login_partial) {
        // NEVER prefill the input with the masked partial: re-saving it would
        // overwrite the real login with "user***". Show it as a hint instead.
        setConfiguredLoginHint(res.dataforseo_login_partial);
      }
    } catch (e) {
      console.warn(e);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      // Only send fields the user actually typed: the backend treats a
      // present-but-empty string as "clear this key", so sending blanks
      // would silently wipe previously saved passwords.
      const payload = {};
      if (dfsLogin.trim()) payload.dataforseo_login = dfsLogin.trim();
      if (dfsPassword.trim()) payload.dataforseo_password = dfsPassword.trim();
      if (ahrefsKey.trim()) payload.ahrefs_api_key = ahrefsKey.trim();
      if (Object.keys(payload).length === 0) {
        setMessageIsError(true);
        setMessage('Nothing to save — type a key first. Leave a field blank to keep its saved value.');
        setSaving(false);
        return;
      }
      const res = await saveApiKeys(payload);
      setMessageIsError(false);
      setMessage(res.message || 'API keys saved successfully.');
      setDfsPassword('');
      setAhrefsKey('');
    } catch (err) {
      setMessageIsError(true);
      setMessage(err.message || 'Failed to save API keys.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4" onClick={backdropClose(onClose)}>
      <div role="dialog" aria-modal="true" aria-label="API keys and device telemetry settings" className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-100 dark:border-slate-800 shadow-2xl max-w-lg w-full p-6 space-y-6 animate-in fade-in zoom-in duration-200">

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-sky-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-50 dark:bg-slate-800 text-sky-600 dark:text-sky-400 rounded-xl border border-sky-100 dark:border-slate-700">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-white text-lg">API Keys & Device Telemetry</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Configure optional credentials and view device edge execution status</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message Banner */}
        {message && (
          <div className={`p-3 border rounded-xl text-xs font-semibold flex items-center gap-2 ${messageIsError
            ? 'bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
            : 'bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'}`}>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {/* Local Device Hardware Telemetry Card */}
        {hardwareInfo && (
          <div className="p-4 bg-sky-50/50 dark:bg-slate-800 rounded-2xl border border-sky-100 dark:border-slate-700 space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
              <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-400">
                <Cpu className="w-4 h-4" /> Device Edge Hardware Telemetry
              </span>
              <span className="px-2 py-0.5 bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 text-[10px] font-mono rounded-full font-bold">
                Local Device Engine Active
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
              <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-sky-100 dark:border-slate-700 text-center">
                <div className="text-[10px] text-slate-400">CPU Threads</div>
                <div className="font-bold text-sky-600">{hardwareInfo.cpu_threads} Cores</div>
              </div>
              <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-sky-100 dark:border-slate-700 text-center">
                <div className="text-[10px] text-slate-400">Device RAM</div>
                <div className="font-bold text-sky-600">~{hardwareInfo.device_ram_gb} GB</div>
              </div>
              <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-sky-100 dark:border-slate-700 text-center">
                <div className="text-[10px] text-slate-400">DNS DoH</div>
                <div className="font-bold text-emerald-600">Cloudflare 1.1.1.1</div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="dfs-login" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              DataForSEO API Login (Username){configuredLoginHint ? ` — saved: ${configuredLoginHint}` : ''}
            </label>
            <input
              id="dfs-login"
              type="text"
              value={dfsLogin}
              onChange={(e) => setDfsLogin(e.target.value)}
              placeholder="e.g. user@domain.com"
              className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono text-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              DataForSEO API Password / Key
            </label>
            <input
              type="password"
              value={dfsPassword}
              onChange={(e) => setDfsPassword(e.target.value)}
              placeholder="••••••••••••••••"
              className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono text-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ahrefs API Key (Optional)
            </label>
            <input
              type="password"
              value={ahrefsKey}
              onChange={(e) => setAhrefsKey(e.target.value)}
              placeholder="ahrefs_v3_••••••••"
              className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono text-slate-800 dark:text-white"
            />
          </div>

          <div className="p-3 bg-sky-50/50 dark:bg-slate-800 rounded-xl border border-sky-100 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>If left empty, OmniResearch uses its device-edge engine & public telemetry feeds.</span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs rounded-xl transition-all shadow-xs inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Keys'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
