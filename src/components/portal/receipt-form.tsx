'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { uploadReceipt } from '@/lib/api-client';
import { cleanTrxInput, normalizeTrxId } from '@/lib/trx';
import { errorKey } from './errors';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ReceiptForm({ paymentId, onSent }: { paymentId: string; onSent: () => void }) {
  const t = useTranslations('Portal');
  const trxId = useId();
  const fileId = useId();
  const [trx, setTrx] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ field: 'trx' | 'file' | 'form'; key: string } | null>(null);
  const previewUrl = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // A preview is a blob the browser keeps until it is released.
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);

  const send = useMutation({
    mutationFn: (v: { trx: string; file: File }) => uploadReceipt(paymentId, v.trx, v.file),
    onSuccess: onSent,
    onError: (e) => setProblem({ field: 'form', key: errorKey(e, 'upload') }),
  });

  function pick(f: File | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = f ? URL.createObjectURL(f) : null;
    setPreview(previewUrl.current);
    setFile(f);
    setProblem(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const id = normalizeTrxId(trx);
    if (!id) return setProblem({ field: 'trx', key: 'errors.trxInvalid' });
    if (!file) return setProblem({ field: 'file', key: 'errors.fileRequired' });
    if (!TYPES.includes(file.type)) return setProblem({ field: 'file', key: 'errors.fileType' });
    if (file.size > MAX_BYTES) return setProblem({ field: 'file', key: 'errors.fileTooLarge' });
    setProblem(null);
    send.mutate({ trx: id, file });
  }

  const err = (field: 'trx' | 'file' | 'form') => (problem?.field === field ? t(problem.key) : null);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={trxId} className="font-medium">
          {t('pay.trxLabel')}
        </label>
        <input
          id={trxId}
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          value={trx}
          onChange={(e) => { setTrx(cleanTrxInput(e.target.value)); setProblem(null); }}
          aria-invalid={problem?.field === 'trx'}
          aria-describedby={`${trxId}-help`}
          className="rounded-xl border border-zinc-300 bg-transparent px-3 py-3 font-mono text-lg tracking-wider dark:border-zinc-700"
          placeholder="20540662887"
        />
        <p id={`${trxId}-help`} className="text-sm text-zinc-600 dark:text-zinc-400">{t('pay.trxHelp')}</p>
        {err('trx') && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{err('trx')}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={fileId} className="font-medium">
          {t('pay.receiptLabel')}
        </label>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('pay.receiptHelp')}</p>
        {/* The browser's own picker is in the browser's language, not the customer's: a button we translate opens it. */}
        <input
          ref={fileInput}
          id={fileId}
          type="file"
          accept={TYPES.join(',')}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          aria-invalid={problem?.field === 'file'}
          tabIndex={-1}
          className="sr-only"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-2.5 font-medium hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
          >
            {file ? t('pay.change') : t('pay.choose')}
          </button>
          {file && <span dir="ltr" className="min-w-0 break-all text-sm text-zinc-600 dark:text-zinc-400">{file.name}</span>}
        </div>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview of the customer's own file
          <img src={preview} alt="" className="mt-1 max-h-64 w-auto self-start rounded-lg border border-zinc-200 object-contain dark:border-zinc-800" />
        )}
        {err('file') && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{err('file')}</p>}
      </div>

      {err('form') && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
          {err('form')}
        </p>
      )}

      <button
        type="submit"
        disabled={send.isPending}
        className="rounded-xl bg-emerald-600 px-4 py-3.5 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {send.isPending ? t('pay.sending') : t('pay.submit')}
      </button>
    </form>
  );
}
