import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AuthCard, FormError, FormField } from '../components/FormField';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { UserRole } from '../types';
import { MIN_PASSWORD_LENGTH } from '../utils/password';

const DASHBOARD: Record<UserRole, string> = {
    [UserRole.ADMIN]: '/admin/dashboard',
    [UserRole.EMPLOYER]: '/employer/dashboard',
    [UserRole.WORKER]: '/worker/dashboard',
};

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
            <AuthCard title="Check your email" text={`If ${email.trim()} has an EZJOB account, we've sent a link to set a new password. It may take a few minutes, and it might be in your spam folder.`}>
                <Button asChild size="lg" className="mt-6 w-full"><Link to="/login">Back to sign in</Link></Button>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Forgot your password?" text="Enter your account email and we'll send you a link to set a new one.">
            <form onSubmit={submit} className="mt-6 space-y-5">
                <FormField id="reset-email" label="Email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
                {error && <FormError>{error}</FormError>}
                <Button type="submit" disabled={busy} size="lg" className="w-full">{busy ? 'Sending…' : 'Send link'}</Button>
            </form>
            <Button asChild variant="link" className="mt-3 w-full"><Link to="/login">Back to sign in</Link></Button>
        </AuthCard>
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
            <AuthCard title="This link has expired" text="Password links work once and only for a short time. Ask for a new one and use the latest email.">
                <Button asChild size="lg" className="mt-6 w-full"><Link to="/forgot-password">Send a new link</Link></Button>
            </AuthCard>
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
        <AuthCard title="Set a new password" text={`For ${user.identifier}. Any other devices will be signed out.`}>
            <form onSubmit={submit} className="mt-6 space-y-5">
                <FormField id="new-password" label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters`} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
                <FormField id="confirm-password" label="Type it again" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
                {error && <FormError>{error}</FormError>}
                <Button type="submit" disabled={busy} size="lg" className="w-full">{busy ? 'Saving…' : 'Save new password'}</Button>
            </form>
        </AuthCard>
    );
};
