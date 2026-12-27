import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { UserRole } from '../types';
import { MIN_PASSWORD_LENGTH } from '../utils/password';

const DASHBOARD: Record<UserRole, string> = {
    [UserRole.ADMIN]: '/admin/dashboard',
    [UserRole.EMPLOYER]: '/employer/dashboard',
    [UserRole.WORKER]: '/worker/dashboard',
};

const Card: React.FC<{ title: string; text: string; children?: React.ReactNode }> = ({ title, text, children }) => (
    <div className="min-h-[70vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-12">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 sm:p-9 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{title}</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{text}</p>
            {children}
        </div>
    </div>
);

const Field: React.FC<{ id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>> = ({ id, label, ...input }) => (
    <div>
        <label htmlFor={id} className="block text-sm font-semibold text-slate-700 dark:text-slate-300">{label}</label>
        <input
            id={id}
            required
            {...input}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
    </div>
);

const ErrorText: React.FC<{ children: string }> = ({ children }) => (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">{children}</p>
);

const buttonClass = 'block w-full rounded-xl bg-blue-600 px-4 py-3.5 text-center text-base font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50';

export const ForgotPasswordPage: React.FC = () => {
    const { requestPasswordReset } = useAuth();
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await requestPasswordReset(email);
            setSent(true);
        } catch (err: any) {
            console.error('Password reset request failed:', err);
            setError(err?.status === 429
                ? 'Too many requests. Please wait a few minutes and try again.'
                : "We couldn't send the email. Please try again later.");
        } finally {
            setBusy(false);
        }
    };

    if (sent) {
        return (
            <Card title="Check your email" text={`If ${email.trim()} has an EZJOB account, we've sent a link to set a new password. It may take a few minutes, and it might be in your spam folder.`}>
                <Link to="/login" className={`${buttonClass} mt-6`}>Back to sign in</Link>
            </Card>
        );
    }

    return (
        <Card title="Forgot your password?" text="Enter your account email and we'll send you a link to set a new one.">
            <form onSubmit={submit} className="mt-6 space-y-4">
                <Field id="reset-email" label="Email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
                {error && <ErrorText>{error}</ErrorText>}
                <button type="submit" disabled={busy} className={buttonClass}>{busy ? 'Sending…' : 'Send link'}</button>
            </form>
            <Link to="/login" className="mt-5 block text-center text-sm font-semibold text-cyan-700 hover:underline dark:text-cyan-400">Back to sign in</Link>
        </Card>
    );
};

/** Where the emailed link lands. Opening it signs the person in, so having a
 * user here means the link was valid. */
export const ResetPasswordPage: React.FC = () => {
    const { user, updatePassword } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    if (!user) {
        return (
            <Card title="This link has expired" text="Password links work once and only for a short time. Ask for a new one and use the latest email.">
                <Link to="/forgot-password" className={`${buttonClass} mt-6`}>Send a new link</Link>
            </Card>
        );
    }

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
            return;
        }
        if (password !== confirm) {
            setError("The two passwords don't match.");
            return;
        }
        setBusy(true);
        setError('');
        try {
            await updatePassword(password);
            showToast('Your password has been changed.', 'success');
            navigate(DASHBOARD[user.role], { replace: true });
        } catch (err: any) {
            console.error('Password update failed:', err);
            setError(err?.message || "We couldn't change your password. Please try again.");
            setBusy(false);
        }
    };

    return (
        <Card title="Set a new password" text={`For ${user.identifier}. Any other devices will be signed out.`}>
            <form onSubmit={submit} className="mt-6 space-y-4">
                <Field id="new-password" label={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
                <Field id="confirm-password" label="Type it again" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
                {error && <ErrorText>{error}</ErrorText>}
                <button type="submit" disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save new password'}</button>
            </form>
        </Card>
    );
};
