import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { AuthCard } from '../components/FormField';
import PassportLayout from '../components/profile/PassportLayout';
import { ShareButtons } from '../components/profile/SharePassport';
import PrivateFileLink from '../components/PrivateFileLink';
import Spinner from '../components/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { fetchWorkerProfile, getSharedPassport, getWorkerCertifications, getWorkerProjects } from '../services/db';
import { UserRole, type Certification, type Project, type WorkerProfile } from '../types';
import { migrateLegacySkills } from '../utils/workerSkills';

interface Passport {
    profile: WorkerProfile;
    projects: Project[];
    certs: Certification[];
}

/**
 * A worker's Skill Passport. /passport/:token is the link the worker shares
 * publicly; /worker/profile/:id is the full record, which the database only
 * returns to the worker, an admin, or an employer they applied to.
 */
export default function PublicWorkerProfile() {
    const { id, token } = useParams<{ id?: string; token?: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [passport, setPassport] = useState<Passport | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setFailed(false);
        setPassport(null);
        try {
            if (token) {
                const shared = await getSharedPassport(token);
                if (shared) setPassport({ profile: shared.profile, projects: shared.projects, certs: shared.certifications });
            } else if (id) {
                const profile = await fetchWorkerProfile(id);
                if (profile) {
                    const [projects, certs] = await Promise.all([getWorkerProjects(profile.id), getWorkerCertifications(profile.id)]);
                    setPassport({ profile, projects, certs });
                }
            }
        } catch (error) {
            console.error('Could not load the Skill Passport:', error);
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [id, token]);

    useEffect(() => { load(); }, [load]);

    if (loading) return <div className="flex min-h-[70vh] items-center justify-center"><Spinner size="lg" /></div>;
    if (failed) {
        return (
            <AuthCard title="We couldn't load this Skill Passport" text="Check your connection and try again.">
                <Button size="lg" className="mt-6 w-full" onClick={load}>Try again</Button>
            </AuthCard>
        );
    }
    if (!passport) {
        return token
            ? <AuthCard title="This link is no longer active" text="Ask the worker for a new one." />
            : <AuthCard title="This Skill Passport is private" text="Ask the worker for their share link." />;
    }

    const { profile } = passport;
    return (
        <>
            {user?.role === UserRole.EMPLOYER && (
                <div data-print-hide className="border-b bg-card">
                    <div className="mx-auto max-w-5xl px-2 py-2 sm:px-4">
                        <Button variant="ghost" onClick={() => navigate(-1)}><ArrowLeft aria-hidden="true" /> Back</Button>
                    </div>
                </div>
            )}
            <PassportLayout
                {...passport}
                profile={{ ...profile, skills: migrateLegacySkills(profile) }}
                shareUrl={token ? window.location.href : null}
                actions={token
                    ? <div className="basis-full sm:basis-auto"><ShareButtons url={window.location.href} name={profile.full_name} /></div>
                    : profile.cv_url && (
                        <PrivateFileLink storedUrl={profile.cv_url} className={buttonVariants({ className: 'flex-1 sm:flex-none' })}>
                            <FileText aria-hidden="true" /> View CV
                        </PrivateFileLink>
                    )}
            />
        </>
    );
}
