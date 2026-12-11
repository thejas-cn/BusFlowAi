import React, { useState } from 'react';
import { Check, KeyRound, Mail, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { useTransit } from '../context/TransitContext';

interface OfficialAccessPanelProps {
  requirePin: boolean;
  onClose?: () => void;
}

export const OfficialAccessPanel: React.FC<OfficialAccessPanelProps> = ({
  requirePin,
  onClose,
}) => {
  const {
    auth,
    verifySetupPin,
    addAuthorizedEmail,
    updateAuthorizedEmail,
    removeAuthorizedEmail,
    updateSetupPin,
    updateConductorPin,
  } = useTransit();

  const [pinInput, setPinInput] = useState('');
  const [pinUnlocked, setPinUnlocked] = useState(!requirePin);
  const [pinError, setPinError] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newConductorPin, setNewConductorPin] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleUnlockPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifySetupPin(pinInput)) {
      setPinUnlocked(true);
      setPinError(null);
    } else {
      setPinError('Invalid Officer Setup PIN.');
    }
  };

  const handleAddEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addAuthorizedEmail(newEmail);
    if (res.ok) {
      setNewEmail('');
      setFeedback({ ok: true, msg: 'Official Gmail ID added and saved.' });
    } else {
      setFeedback({ ok: false, msg: res.error ?? 'Could not add email.' });
    }
  };

  const handleSaveEdit = (oldEmail: string) => {
    const res = updateAuthorizedEmail(oldEmail, editValue);
    if (res.ok) {
      setEditingEmail(null);
      setEditValue('');
      setFeedback({ ok: true, msg: 'Official Gmail ID updated.' });
    } else {
      setFeedback({ ok: false, msg: res.error ?? 'Could not update email.' });
    }
  };

  const handleRemove = (email: string) => {
    const res = removeAuthorizedEmail(email);
    if (res.ok) {
      setFeedback({ ok: true, msg: `Removed ${email}.` });
    } else {
      setFeedback({ ok: false, msg: res.error ?? 'Could not remove email.' });
    }
  };

  const handleUpdatePin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateSetupPin(newPin);
    if (res.ok) {
      setNewPin('');
      setFeedback({ ok: true, msg: 'Officer Setup PIN updated.' });
    } else {
      setFeedback({ ok: false, msg: res.error ?? 'Could not update PIN.' });
    }
  };

  const handleUpdateConductorPin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateConductorPin(newConductorPin);
    if (res.ok) {
      setNewConductorPin('');
      setFeedback({ ok: true, msg: 'Conductor Duty PIN updated.' });
    } else {
      setFeedback({ ok: false, msg: res.error ?? 'Could not update Conductor PIN.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-white">
            Manage Official Access IDs
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Configure authorized BMTC Depot officer @gmail.com accounts. Saved locally across sessions.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {!pinUnlocked ? (
        <form
          onSubmit={handleUnlockPin}
          className="rounded-2xl border border-white/10 bg-[#080B11] p-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA]">
            <KeyRound className="h-4 w-4" />
            <span>Officer Setup PIN Verification</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Enter the Officer Setup PIN (default: <span className="font-mono text-slate-200">2026</span>) to customize authorized Gmail IDs.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter Setup PIN"
              className="min-h-[44px] flex-1 rounded-2xl border border-white/10 bg-[#0E121B] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#60A5FA] focus:outline-none"
            />
            <button
              type="submit"
              className="btn-electric-pill min-h-[44px] px-5 text-xs"
            >
              Unlock Settings
            </button>
          </div>
          {pinError && <p className="mt-2 text-xs font-medium text-red-400">{pinError}</p>}
        </form>
      ) : (
        <div className="space-y-4">
          {feedback && (
            <div
              className={`rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-red-500/35 bg-red-500/10 text-red-300'
              }`}
            >
              {feedback.msg}
            </div>
          )}

          {/* Add New Official Gmail */}
          <form onSubmit={handleAddEmail} className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Add Official Gmail ID
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="officer.name@gmail.com"
                  className="min-h-[44px] w-full rounded-2xl border border-white/10 bg-[#080B11] pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#60A5FA] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="btn-electric-pill flex min-h-[44px] items-center justify-center gap-1.5 px-5 text-xs"
              >
                <Plus className="h-4 w-4" />
                <span>Add Gmail</span>
              </button>
            </div>
          </form>

          {/* Authorized List */}
          <div>
            <p className="mb-2 text-xs font-medium text-slate-300">
              Authorized Official Gmail IDs ({auth.authorizedEmails.length})
            </p>
            <div className="divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/10 bg-[#080B11]">
              {auth.authorizedEmails.map((email) => {
                const isEditing = editingEmail === email;
                return (
                  <div
                    key={email}
                    className="flex min-h-[52px] items-center justify-between gap-2 px-3.5 py-2"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="email"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="min-h-[38px] flex-1 rounded-xl border border-[#60A5FA]/60 bg-[#0E121B] px-3 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(email)}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                          aria-label="Save Gmail"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEmail(null)}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-slate-400 hover:text-white"
                          aria-label="Cancel edit"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[#05070A]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </span>
                          <span className="truncate font-mono text-xs text-slate-100">{email}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEmail(email);
                              setEditValue(email);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white"
                            aria-label={`Edit ${email}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemove(email)}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-red-500/15 hover:text-red-400"
                            aria-label={`Remove ${email}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Update Setup PIN */}
          <form
            onSubmit={handleUpdatePin}
            className="rounded-2xl border border-white/10 bg-[#080B11] p-3.5"
          >
            <label className="block text-xs font-medium text-slate-300">
              Change Officer Setup PIN (current: <span className="font-mono text-white">{auth.setupPin}</span>)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                type="password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="New 4–8 digit PIN"
                className="min-h-[42px] flex-1 rounded-2xl border border-white/10 bg-[#0E121B] px-3.5 text-xs text-white placeholder:text-slate-500 focus:border-[#60A5FA] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-full border border-white/10 bg-white/[0.04] px-4 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                Save PIN
              </button>
            </div>
          </form>

          {/* Update Conductor PIN */}
          <form
            onSubmit={handleUpdateConductorPin}
            className="rounded-2xl border border-white/10 bg-[#080B11] p-3.5"
          >
            <label className="block text-xs font-medium text-slate-300">
              Change Conductor Duty PIN (current: <span className="font-mono text-white">{auth.conductorPin}</span>)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                type="password"
                value={newConductorPin}
                onChange={(e) => setNewConductorPin(e.target.value)}
                placeholder="New 4–8 digit Conductor PIN"
                className="min-h-[42px] flex-1 rounded-2xl border border-white/10 bg-[#0E121B] px-3.5 text-xs text-white placeholder:text-slate-500 focus:border-[#60A5FA] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-full border border-white/10 bg-white/[0.04] px-4 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                Save PIN
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
