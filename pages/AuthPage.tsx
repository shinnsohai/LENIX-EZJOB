import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Briefcase, HardHat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthCard, FormError, FormField } from '../components/FormField';
import { useAuth } from '../contexts/AuthContext';
import { useLocale } from '../contexts/LocaleContext';
import { UserRole } from '../types';
import { cn } from '../utils/cn';
import { MIN_PASSWORD_LENGTH } from '../utils/password';
import { clearReturnTo, peekReturnTo, rememberReturnTo } from '../utils/returnTo';

interface AuthPageProps {
    mode: 'login' | 'register';
}

const ROLES = [
    { value: UserRole.WORKER, label: "I'm looking for work", icon: HardHat },
    { value: UserRole.EMPLOYER, label: "I'm hiring", icon: Briefcase },
];

const DASHBOARD: Record<UserRole, string> = {
    [UserRole.ADMIN]: '/admin/dashboard',
    [UserRole.EMPLOYER]: '/employer/dashboard',
    [UserRole.WORKER]: '/worker/dashboard',
};

const friendlyError = (err: any): string => {
    switch (err?.code) {
        case 'invalid_credentials': return "That email and password don't match. Check them and try again.";
        case 'email_not_confirmed': return 'Please confirm your email first. Open the link we sent you, then sign in.';
        case 'user_already_exists': return 'That email already has an account. Sign in instead.';
        default: return err?.message || 'Something went wrong. Please try again.';
    }
};

const AuthPage: React.FC<AuthPageProps> = ({ mode }) => {
    const { login, register, user, signInWithGoogle } = useAuth();
    const { t } = useLocale();
    const navigate = useNavigate();
    const { state } = useLocation();
    const isRegister = mode === 'register';

    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState<UserRole>(state?.role === UserRole.EMPLOYER ? UserRole.EMPLOYER : UserRole.WORKER);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    // Set when the account exists but the email must be confirmed first.
    const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);

    // The page that sent them here: a job they tapped Apply on, or a page that
    // needs an account.
    const cameFrom: string | null = state?.from?.pathname ? `${state.from.pathname}${state.from.search ?? ''}` : null;
    useEffect(() => {
        if (cameFrom) rememberReturnTo(cameFrom);
    }, [cameFrom]);
    const isApplying = (cameFrom ?? peekReturnTo())?.startsWith('/jobs/');

    // Covers signing in here, landing back from Google or a confirmation
    // email, and opening this page while already signed in.
    const redirected = useRef(false);
    useEffect(() => {
        if (!user || redirected.current) return;
        redirected.current = true;
        const destination = peekReturnTo() ?? DASHBOARD[user.role];
        clearReturnTo();
        navigate(destination, { replace: true });
    }, [user, navigate]);

    const handleGoogleSignIn = async () => {
        setError('');
        setIsLoading(true);
        try {
            // Leaves the page for Google on success.
            await signInWithGoogle(isRegister ? role : undefined);
        } catch (err) {
            console.error(err);
            setError(friendlyError(err));
            setIsLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (isRegister && password.length < MIN_PASSWORD_LENGTH) {
            setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
            return;
        }

        setIsLoading(true);
        try {
            if (isRegister) {
                const { needsEmailConfirmation } = await register(identifier, password, role);
                if (needsEmailConfirmation) setPendingConfirmationEmail(identifier.trim());
            } else {
                await login(identifier, password);
            }
            // The effect above redirects once AuthContext resolves the user.
        } catch (err) {
            console.error(err);
            setError(friendlyError(err));
        } finally {
            setIsLoading(false);
        }
    };

    if (pendingConfirmationEmail) {
        return (
            <AuthCard
                title="Check your email"
                text={`We sent a link to ${pendingConfirmationEmail}. Open it to finish creating your account. It might be in your spam folder.`}
            >
                <Button asChild size="lg" className="mt-6 w-full"><Link to="/login">Go to sign in</Link></Button>
            </AuthCard>
        );
    }

    return (
        <AuthCard
            title={isRegister ? 'Create your account' : 'Sign in'}
            text={isApplying ? t('apply.loginToApply') : undefined}
        >
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {isRegister && (
                    <fieldset>
                        <legend className="sr-only">What brings you here?</legend>
                        <div className="grid grid-cols-2 gap-2">
                            {ROLES.map(({ value, label, icon: Icon }) => (
                                <label
                                    key={value}
                                    className={cn(
                                        'flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-4 text-center text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-ring',
                                        role === value ? 'border-primary bg-accent text-accent-foreground' : 'text-muted-foreground',
                                    )}
                                >
                                    <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                                    <Icon size={24} aria-hidden="true" />
                                    {label}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                )}

                <FormField id="identifier" label="Email" type="email" autoComplete="username" required value={identifier} onChange={e => setIdentifier(e.target.value)} />
                <div>
                    <FormField
                        id="password"
                        label="Password"
                        type="password"
                        autoComplete={isRegister ? 'new-password' : 'current-password'}
                        required
                        hint={isRegister ? `At least ${MIN_PASSWORD_LENGTH} characters` : undefined}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                    />
                    {!isRegister && (
                        <Button asChild variant="link" className="-mb-3 h-11 px-0"><Link to="/forgot-password">Forgot password?</Link></Button>
                    )}
                </div>

                {error && <FormError>{error}</FormError>}

                <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
                    {isLoading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
                </Button>
            </form>

            <div className="my-5 flex items-center gap-3 text-sm text-muted-foreground" aria-hidden="true">
                <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
            </div>

            <Button variant="outline" size="lg" className="w-full" onClick={handleGoogleSignIn} disabled={isLoading}>
                <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                    <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                    <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                    <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                </svg>
                Continue with Google
            </Button>

            <div className="mt-6 border-t pt-5 text-center">
                <p className="text-muted-foreground">{isRegister ? 'Already have an account?' : 'New to EZJOB?'}</p>
                <Button asChild variant="secondary" size="lg" className="mt-3 w-full">
                    <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create a free account'}</Link>
                </Button>
            </div>
        </AuthCard>
    );
};

export default AuthPage;
