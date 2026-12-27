import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { getWorkerPrivacy, setPassportSharing, setVisibleToEmployers } from '../../services/db';
import { useToast } from '../../contexts/ToastContext';

const Toggle: React.FC<{
    label: string;
    description: string;
    checked: boolean;
    disabled: boolean;
    onChange: (next: boolean) => void;
}> = ({ label, description, checked, disabled, onChange }) => (
    <div className="flex items-start justify-between gap-4">
        <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{label}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
        </div>
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${checked ? 'bg-cyan-600' : 'bg-slate-300 dark:bg-slate-700'}`}
        >
            <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
        </button>
    </div>
);

/** The worker's own controls over who can see their Skill Passport. */
const PassportPrivacyPanel: React.FC<{
    userId: string;
    onShareTokenChange: (token: string | null) => void;
}> = ({ userId, onShareTokenChange }) => {
    const { showToast } = useToast();
    const [visible, setVisible] = useState(false);
    const [shared, setShared] = useState(false);
    const [busy, setBusy] = useState(true);

    useEffect(() => {
        let cancelled = false;
        getWorkerPrivacy(userId).then(settings => {
            if (cancelled) return;
            setVisible(settings.visibleToEmployers);
            setShared(!!settings.shareToken);
            onShareTokenChange(settings.shareToken);
            setBusy(false);
        }).catch(error => {
            // Stays disabled: showing "off" as a changeable state would be a guess.
            console.error('Could not load privacy settings:', error);
        });
        return () => { cancelled = true; };
    }, [userId, onShareTokenChange]);

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        try {
            await action();
        } catch (error) {
            console.error('Could not save privacy setting:', error);
            showToast("Your setting wasn't saved. Please try again.", 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <section data-print-hide aria-label="Who can see your Skill Passport" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                    <Lock size={16} className="text-cyan-600 dark:text-cyan-400" /> Who can see your Skill Passport
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Employers you apply to can always see your full details, CV and certificates. If you withdraw an application, they no longer can.
                </p>
                <div className="mt-4 grid gap-5 md:grid-cols-2 md:gap-10">
                    <Toggle
                        label="Let employers find me"
                        description="Employers can see your trade, skills and years of experience. Not your name, photo or files."
                        checked={visible}
                        disabled={busy}
                        onChange={next => run(async () => {
                            await setVisibleToEmployers(userId, next);
                            setVisible(next);
                        })}
                    />
                    <Toggle
                        label="Share my Skill Passport by link"
                        description="Anyone with your link or QR code can see it, without your CV, certificate files or health details. Switching this off stops the link for good."
                        checked={shared}
                        disabled={busy}
                        onChange={next => run(async () => {
                            const token = await setPassportSharing(next);
                            setShared(!!token);
                            onShareTokenChange(token);
                        })}
                    />
                </div>
            </div>
        </section>
    );
};

export default PassportPrivacyPanel;
