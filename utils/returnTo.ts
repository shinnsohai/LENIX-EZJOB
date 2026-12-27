// Remembers the page someone was on when we sent them to sign in. It lives in
// localStorage because signing in can leave the page: Google redirects away,
// and the email confirmation link opens a new tab.
const KEY = 'ezjob_return_to';
const MAX_AGE_MS = 60 * 60 * 1000;

export const rememberReturnTo = (path: string) => {
    try {
        localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
    } catch {
        // Storage disabled: they land on their dashboard instead.
    }
};

export const peekReturnTo = (): string | null => {
    try {
        const { path, at } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        const isInternal = typeof path === 'string' && /^\/(?![/\\])/.test(path);
        return isInternal && Date.now() - at < MAX_AGE_MS ? path : null;
    } catch {
        return null;
    }
};

export const clearReturnTo = () => {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // Nothing stored.
    }
};
