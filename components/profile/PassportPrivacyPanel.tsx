import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { getWorkerPrivacy, setPassportSharing, setVisibleToEmployers } from '../../services/db';
import { useToast } from '../../contexts/ToastContext';

export interface PassportPrivacy {
    visible: boolean;
    shareToken: string | null;
    /** Loading or saving. */
    busy: boolean;
    failed: boolean;
    setVisible: (next: boolean) => void;
    setSharing: (next: boolean) => void;
}

/** The worker's own choices over who can see their Skill Passport. */
export const usePassportPrivacy = (userId: string): PassportPrivacy => {
    const { showToast } = useToast();
    const [visible, setVisible] = useState(false);
    const [shareToken, setShareToken] = useState<string | null>(null);
    const [busy, setBusy] = useState(true);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getWorkerPrivacy(userId).then(settings => {
            if (cancelled) return;
            setVisible(settings.visibleToEmployers);
            setShareToken(settings.shareToken);
            setBusy(false);
        }).catch(error => {
            // Stays busy: showing "off" as a changeable state would be a guess.
            console.error('Could not load privacy settings:', error);
            if (!cancelled) setFailed(true);
        });
        return () => { cancelled = true; };
    }, [userId]);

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

    return {
        visible, shareToken, busy, failed,
        setVisible: next => run(async () => {
            await setVisibleToEmployers(userId, next);
            setVisible(next);
        }),
        setSharing: next => run(async () => setShareToken(await setPassportSharing(next))),
    };
};

export const PrivacyLoadError = () => (
    <p role="alert" className="text-sm font-medium text-destructive">We couldn't load your privacy settings. Refresh the page to try again.</p>
);

const Setting: React.FC<{ label: string; description: string } & React.ComponentProps<typeof Switch>> = ({ label, description, ...control }) => (
    <div className="flex items-start justify-between gap-4">
        <div>
            <p className="font-semibold">{label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <Switch aria-label={label} {...control} />
    </div>
);

export const ShareSetting: React.FC<{ privacy: PassportPrivacy }> = ({ privacy }) => (
    <Setting
        label="Share by link"
        description="Anyone with your link or QR code can see your passport, but not your CV, certificate files or work pass. Switching this off stops the link for good."
        checked={!!privacy.shareToken}
        disabled={privacy.busy}
        onCheckedChange={privacy.setSharing}
    />
);

const PassportPrivacyPanel: React.FC<{ privacy: PassportPrivacy }> = ({ privacy }) => (
    <Card data-print-hide>
        <CardHeader className="pb-4">
            <h2 className="text-lg font-bold leading-tight">Who can see this</h2>
        </CardHeader>
        <CardContent className="space-y-5">
            <p className="text-sm text-muted-foreground">
                Employers you apply to always see everything here, including your CV and certificates. If you withdraw, they no longer can.
            </p>
            {privacy.failed && <PrivacyLoadError />}
            <Setting
                label="Let employers find me"
                description="Employers can see your trade, skills and years of experience. Not your name, photo or files."
                checked={privacy.visible}
                disabled={privacy.busy}
                onCheckedChange={privacy.setVisible}
            />
            <ShareSetting privacy={privacy} />
        </CardContent>
    </Card>
);

export default PassportPrivacyPanel;
