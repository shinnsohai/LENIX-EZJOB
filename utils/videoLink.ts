const VIDEO_SITES = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com|tiktok\.com|vimeo\.com|facebook\.com|fb\.watch|instagram\.com|twitter\.com|x\.com|drive\.google\.com|dropbox\.com)\/.+)$/i;

/** The https link for a video on a site we accept, or null for anything else. */
export const videoLink = (text: string | null | undefined): string | null => {
    const match = VIDEO_SITES.exec((text ?? '').trim());
    return match ? `https://${match[1]}` : null;
};
