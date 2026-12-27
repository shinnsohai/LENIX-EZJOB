import { useEffect, useState } from 'react';
import ReactPlayer from 'react-player';
import { ExternalLink } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';

/** Plays the video here when its site allows that; otherwise links to it
 * (Instagram, TikTok and Google Drive links can't be played in the page). */
export default function VideoEmbed({ url, label }: { url: string; label: string }) {
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [url]);

    if (failed || !ReactPlayer.canPlay(url)) {
        return (
            <a href={url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', className: 'w-full' })}>
                <ExternalLink aria-hidden="true" /> Watch {label}
            </a>
        );
    }

    return (
        <div className="aspect-video overflow-hidden rounded-xl bg-slate-950">
            <ReactPlayer url={url} width="100%" height="100%" controls light onError={() => setFailed(true)} />
        </div>
    );
}
