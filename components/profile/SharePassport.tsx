import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PrivacyLoadError, ShareSetting, type PassportPrivacy } from './PassportPrivacyPanel';
import { useToast } from '../../contexts/ToastContext';

/** A QR image for the link, made in the browser. */
export const useQrCode = (url: string | null | undefined): string | null => {
    const [image, setImage] = useState<string | null>(null);
    useEffect(() => {
        setImage(null);
        if (!url) return;
        let cancelled = false;
        QRCode.toDataURL(url, { width: 320, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
            .then(dataUrl => { if (!cancelled) setImage(dataUrl); })
            .catch(error => console.error('Could not make the QR code:', error));
        return () => { cancelled = true; };
    }, [url]);
    return image;
};

export const ShareButtons: React.FC<{ url: string; name: string }> = ({ url, name }) => {
    const { showToast } = useToast();

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            showToast('Link copied.', 'success');
        } catch (error) {
            console.error('Could not copy the link:', error);
            showToast("The link couldn't be copied. Press and hold it to copy it yourself.", 'error');
        }
    };

    const send = () => navigator.share({ title: `${name}'s Skill Passport`, url }).catch(error => {
        // Closing the share menu is not a failure.
        if (error?.name !== 'AbortError') copy();
    });

    return (
        <div className="flex gap-2">
            {typeof navigator.share === 'function' && (
                <Button className="flex-1" onClick={send}><Send aria-hidden="true" /> Send link</Button>
            )}
            <Button variant="outline" className="flex-1" onClick={copy}><Copy aria-hidden="true" /> Copy link</Button>
        </div>
    );
};

export const ShareDialog: React.FC<{ privacy: PassportPrivacy; url: string | null; name: string; onClose: () => void }> = ({ privacy, url, name, onClose }) => {
    const qr = useQrCode(url);
    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Share your Skill Passport</DialogTitle>
                    <DialogDescription>Send it on WhatsApp, or let an employer scan the code from your phone.</DialogDescription>
                </DialogHeader>
                <div className="rounded-2xl border p-4">
                    {privacy.failed ? <PrivacyLoadError /> : <ShareSetting privacy={privacy} />}
                </div>
                {url && (
                    <>
                        <div className="grid justify-items-center gap-3 rounded-2xl bg-muted p-4">
                            {qr && <img src={qr} alt="QR code for your Skill Passport" className="h-44 w-44 rounded-xl" />}
                            <p className="break-all text-center text-sm text-muted-foreground">{url}</p>
                        </div>
                        <ShareButtons url={url} name={name} />
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
};
