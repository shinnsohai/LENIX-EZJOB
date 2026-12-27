import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpDown, Briefcase, Search } from 'lucide-react';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getWorkerApplications, withdrawApplication } from '../services/db';
import Spinner from '../components/Spinner';
import type { Application } from '../types';

const STATUS: Record<Application['status'], { label: string; variant: BadgeProps['variant'] }> = {
    Submitted: { label: 'Sent', variant: 'secondary' },
    Viewed: { label: 'Seen by employer', variant: 'default' },
    Shortlisted: { label: 'Shortlisted', variant: 'success' },
    Hired: { label: 'Hired', variant: 'success' },
    Rejected: { label: 'Not selected', variant: 'destructive' },
    Withdrawn: { label: 'Withdrawn', variant: 'outline' },
};

export default function AppliedJobsPage() {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [applications, setApplications] = useState<Application[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
    const [confirming, setConfirming] = useState<Application | null>(null);
    const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

    const fetchApplications = useCallback(async () => {
        if (!user) { setLoading(false); return; }
        setLoading(true);
        setApplications(await getWorkerApplications(user.id));
        setLoading(false);
    }, [user]);

    useEffect(() => {
        fetchApplications();
    }, [fetchApplications]);

    const term = searchTerm.trim().toLowerCase();
    const shown = applications
        .filter(app => !term || [app.job_title, app.employer_name, app.location].some(text => text?.toLowerCase().includes(term)))
        .sort((a, b) => (new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()) * (sortOrder === 'newest' ? 1 : -1));

    const handleWithdraw = async (id: string) => {
        setWithdrawingId(id);
        try {
            await withdrawApplication(id);
            setApplications(prev => prev.map(app => app.id === id ? { ...app, status: 'Withdrawn' } : app));
            showToast('Application withdrawn.', 'success');
        } catch (error) {
            console.error("Error withdrawing application:", error);
            showToast("We couldn't withdraw your application. Please try again.", 'error');
        } finally {
            setWithdrawingId(null);
        }
    };

    if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" /></div>;

    return (
        <div className="min-h-[70vh] bg-muted">
            <AlertDialog open={!!confirming} onOpenChange={open => { if (!open) setConfirming(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Withdraw this application?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base">
                            {confirming?.employer_name} will see that you withdrew from the {confirming?.job_title} job. You can apply again later.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="h-12 text-base">Keep it</AlertDialogCancel>
                        <AlertDialogAction
                            className={buttonVariants({ variant: 'destructive', size: 'lg' })}
                            onClick={() => { if (confirming) handleWithdraw(confirming.id); }}
                        >
                            Withdraw
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Applied jobs</h1>

                {applications.length === 0 ? (
                    <Card className="mt-6">
                        <CardContent className="flex flex-col items-center !p-10 text-center">
                            <Briefcase size={40} className="text-muted-foreground" aria-hidden="true" />
                            <h2 className="mt-4 text-lg font-bold">No applications yet</h2>
                            <p className="mt-1 text-muted-foreground">Jobs you apply for show up here, with their latest status.</p>
                            <Button asChild size="lg" className="mt-6"><Link to="/jobs">Find jobs</Link></Button>
                        </CardContent>
                    </Card>
                ) : (
                    <>
                        <div className="mt-5 flex gap-2">
                            <div className="relative flex-1">
                                <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                                <Input
                                    type="search"
                                    aria-label="Search by job, company or location"
                                    placeholder="Search"
                                    className="pl-10"
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <Button variant="outline" className="px-3.5" onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}>
                                <ArrowUpDown aria-hidden="true" /> {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
                            </Button>
                        </div>

                        {shown.length === 0 && <p className="mt-8 text-center text-muted-foreground">Nothing matches “{searchTerm}”.</p>}

                        <ul className="mt-4 space-y-3">
                            {shown.map(app => {
                                const status = STATUS[app.status];
                                return (
                                    <li key={app.id}>
                                        <Card>
                                            <CardContent className="!p-5">
                                                <Badge variant={status.variant}>{status.label}</Badge>
                                                <h2 className="mt-2 text-lg font-bold leading-snug">
                                                    <Link to={`/jobs/${app.job_id}`} className="underline-offset-4 hover:text-primary hover:underline">{app.job_title}</Link>
                                                </h2>
                                                <p className="mt-1 text-muted-foreground">
                                                    <Link to={`/employer/profile/${app.employer_id}`} className="underline-offset-4 hover:text-primary hover:underline">{app.employer_name}</Link>
                                                    {app.location && ` · ${app.location}`}
                                                </p>
                                                <div className="-mb-2 mt-1 flex min-h-[2.75rem] flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                                                    <span>Applied {new Date(app.appliedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                                    {app.status !== 'Withdrawn' && (
                                                        <Button
                                                            variant="ghost"
                                                            className="-mr-3 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                            disabled={withdrawingId === app.id}
                                                            onClick={() => setConfirming(app)}
                                                        >
                                                            {withdrawingId === app.id ? 'Withdrawing…' : 'Withdraw'}
                                                        </Button>
                                                    )}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}
            </div>
        </div>
    );
}
