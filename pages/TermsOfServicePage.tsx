
import React from 'react';
import { useSiteContent } from '../contexts/SiteContentContext';

const TermsOfServicePage: React.FC = () => {
    const { legalPagesContent } = useSiteContent();

    return (
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
            <h1 className="text-3xl font-extrabold tracking-tight">Terms of Service</h1>
            <p className="mt-4 whitespace-pre-wrap leading-relaxed text-muted-foreground">{legalPagesContent.termsOfService}</p>
        </div>
    );
};

export default TermsOfServicePage;
