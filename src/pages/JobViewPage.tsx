import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, Loader2 } from 'lucide-react';
import { getJobRequest } from '../services/jobs/jobService';
import { JobRequest } from '../types/marketplace';
import { JobFeedCard } from '../components/cards/JobFeedCard';

export function JobViewPage() {
  const { jobId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [job, setJob] = useState<JobRequest | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    if (jobId) void getJobRequest(jobId).then(setJob).finally(() => setLoading(false));
    else setLoading(false);
  }, [jobId]);
  if (loading) return <div className="mx-auto flex max-w-[780px] items-center justify-center gap-2 px-4 py-16 text-sm text-[var(--bc-text-secondary)]"><Loader2 className="h-4 w-4 animate-spin" /> Loading job post...</div>;
  if (!job) return <div className="mx-auto max-w-[780px] px-4 py-12 text-center text-sm text-[var(--bc-text-secondary)]">This job post is no longer available.</div>;
  return <main className="mx-auto max-w-[780px] px-4 py-6"><button type="button" onClick={() => navigate('/chats', { state: { conversationId: location.state?.returnConversationId } })} className="mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-[var(--bc-text-secondary)] hover:bg-[var(--bc-bg-elevated)] hover:text-[var(--bc-text-primary)]"><ArrowLeft className="h-4 w-4" /> Back to chat</button><div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--bc-text-primary)]"><Briefcase className="h-4 w-4 text-[#4DA3FF]" /> {job.customerName} &gt; {job.title}</div><JobFeedCard job={job} expanded onToggleExpand={() => undefined} hideExpandControl isOwnJob={false} /></main>;
}
