import React, { useState } from 'react';
import { getFileUrl } from '../services/db';
import { useToast } from '../contexts/ToastContext';

interface PrivateFileLinkProps {
    /** The URL stored on the record (cv_url / document_url). */
    storedUrl: string;
    className?: string;
    children: React.ReactNode;
}

/** Opens a worker's CV or certificate in a new tab via a short-lived link. */
const PrivateFileLink: React.FC<PrivateFileLinkProps> = ({ storedUrl, className, children }) => {
    const { showToast } = useToast();
    const [opening, setOpening] = useState(false);

    const open = async () => {
        // Opened before the await: browsers block popups that don't come
        // straight from the click.
        const tab = window.open('about:blank', '_blank');
        if (tab) tab.opener = null;
        setOpening(true);
        try {
            const url = await getFileUrl(storedUrl);
            if (tab) tab.location.href = url;
            else window.location.href = url;
        } catch (error) {
            console.error('Could not open file:', error);
            tab?.close();
            showToast("This file couldn't be opened. You may not have access to it.", 'error');
        } finally {
            setOpening(false);
        }
    };

    return (
        <button type="button" onClick={open} disabled={opening} className={`${className ?? ''} cursor-pointer disabled:opacity-60`}>
            {children}
        </button>
    );
};

export default PrivateFileLink;
