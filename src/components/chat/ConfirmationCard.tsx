'use client';

import { useState } from 'react';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { useSWRConfig } from 'swr';
import { Button } from '@/components/ui/Button';
import { ApiClientError, cancelActionApi, confirmActionApi } from '@/lib/api-client';

export interface ConfirmationCardProps {
  confirmationId: string;
  title: string;
  summary: string;
  expiresAt?: string;
  onResolved?: (outcome: { status: 'CONFIRMED' | 'CANCELLED'; summary: string }) => void;
}

const RESOLVED_STORAGE_PREFIX = 'todo-confirmation-';

function getStoredStatus(id: string): 'CONFIRMED' | 'CANCELLED' | null {
  if (typeof window === 'undefined') return null;
  const val = window.localStorage.getItem(`${RESOLVED_STORAGE_PREFIX}${id}`);
  if (val === 'CONFIRMED' || val === 'CANCELLED') return val;
  return null;
}

export function ConfirmationCard({
  confirmationId,
  title,
  summary,
  onResolved,
}: ConfirmationCardProps) {
  const { mutate } = useSWRConfig();
  const [resolvedStatus, setResolvedStatus] = useState<'CONFIRMED' | 'CANCELLED' | null>(() =>
    getStoredStatus(confirmationId),
  );
  const [loadingAction, setLoadingAction] = useState<'confirm' | 'cancel' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    setErrorMsg(null);
    setLoadingAction('confirm');
    try {
      const res = await confirmActionApi(confirmationId);
      setResolvedStatus('CONFIRMED');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(`${RESOLVED_STORAGE_PREFIX}${confirmationId}`, 'CONFIRMED');
      }
      await mutate((key) => typeof key === 'string' && key.startsWith('/api/tasks'));
      onResolved?.({ status: 'CONFIRMED', summary: res.confirmation.summary });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not confirm deletion. Please try again.');
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const handleCancel = async () => {
    setErrorMsg(null);
    setLoadingAction('cancel');
    try {
      const res = await cancelActionApi(confirmationId);
      setResolvedStatus('CANCELLED');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(`${RESOLVED_STORAGE_PREFIX}${confirmationId}`, 'CANCELLED');
      }
      onResolved?.({ status: 'CANCELLED', summary: res.confirmation.summary });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not cancel deletion. Please try again.');
      }
    } finally {
      setLoadingAction(null);
    }
  };

  if (resolvedStatus === 'CONFIRMED') {
    return (
      <div
        role="status"
        data-testid={`confirmation-card-${confirmationId}`}
        className="my-2 flex items-center gap-2 rounded-lg border border-success/30 bg-success-subtle px-3 py-2 text-[13px] font-medium text-success"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <span>Confirmed: deleted &ldquo;{title}&rdquo;.</span>
      </div>
    );
  }

  if (resolvedStatus === 'CANCELLED') {
    return (
      <div
        role="status"
        data-testid={`confirmation-card-${confirmationId}`}
        className="my-2 flex items-center gap-2 rounded-lg border border-line bg-sunken px-3 py-2 text-[13px] font-medium text-ink-2"
      >
        <XCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <span>Cancelled: kept &ldquo;{title}&rdquo;.</span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-testid={`confirmation-card-${confirmationId}`}
      className="my-2 rounded-lg border border-warning/40 bg-warning-subtle p-4"
    >
      <div className="flex items-center gap-2 text-warning">
        <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <h3 className="text-[15px] font-semibold leading-5 text-ink">Confirmation required</h3>
      </div>

      <div className="mt-2 rounded-md border border-line-subtle bg-surface px-3 py-2 text-[13px] text-ink">
        <p className="font-medium">{summary}</p>
        <p className="mt-0.5 text-ink-2">Deleting &ldquo;{title}&rdquo; cannot be undone.</p>
      </div>

      {errorMsg && (
        <p className="mt-2 text-[12px] font-medium text-danger" role="alert">
          {errorMsg}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="danger"
          size="sm"
          loading={loadingAction === 'confirm'}
          disabled={loadingAction !== null}
          onClick={() => void handleConfirm()}
        >
          Confirm
        </Button>
        <Button
          variant="secondary"
          size="sm"
          loading={loadingAction === 'cancel'}
          disabled={loadingAction !== null}
          onClick={() => void handleCancel()}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
