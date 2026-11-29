import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { StudentState } from '../domain/types';
import { STATE_LABEL } from '../domain/rules';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ciruela text-white hover:bg-ciruela-claro',
  secondary: 'bg-white text-ciruela border border-rosa-borde hover:bg-rosa-suave',
  ghost: 'text-ciruela hover:bg-rosa-suave',
  danger: 'bg-alerta text-white hover:opacity-90',
};

export function Button({ variant = 'secondary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-4 py-2 text-sm font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ciruela focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-rosa-borde bg-white p-4 shadow-sm sm:p-5 ${className}`}>{children}</section>;
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-titulo text-2xl text-ciruela sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-tinta-suave">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATE_STYLE: Record<StudentState, string> = {
  consulta: 'bg-crema text-tinta border-rosa-borde',
  inscripta: 'bg-rosa-suave text-ciruela border-rosa',
  cursando: 'bg-ciruela text-white border-ciruela',
  egresada: 'bg-white text-ciruela border-ciruela',
  baja: 'bg-gray-100 text-tinta-suave border-gray-300',
};

export function StateBadge({ state }: { state: StudentState }) {
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATE_STYLE[state]}`}>{STATE_LABEL[state]}</span>;
}

export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-rosa-borde bg-white/60 p-8 text-center">
      <p className="font-titulo text-lg text-ciruela">{title}</p>
      <p className="mt-1 text-sm text-tinta-suave">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-bold text-tinta">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-tinta-suave">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-xs font-bold text-alerta">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClass =
  'w-full rounded-xl border border-rosa-borde bg-white px-3 py-2 text-sm text-tinta focus:border-ciruela focus:outline-none focus:ring-2 focus:ring-rosa-suave aria-[invalid=true]:border-alerta';

/** Modal accesible con <dialog>: Escape cierra, el foco queda adentro. */
export function Modal({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-[calc(100%-1.5rem)] max-w-xl rounded-2xl border border-rosa-borde bg-crema p-0 text-tinta shadow-xl backdrop:bg-ciruela/40"
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-rosa-borde px-5 py-4">
            <h2 id={id} className="font-titulo text-xl text-ciruela">
              {title}
            </h2>
            <button type="button" onClick={onClose} className="rounded-lg px-2 text-xl leading-none text-tinta-suave hover:bg-rosa-suave" aria-label="Cerrar">
              ×
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-rosa-borde px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Confirm({
  open,
  title,
  text,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm">{text}</p>
      {children}
    </Modal>
  );
}

export function Notice({ kind, children }: { kind: 'info' | 'warn' | 'error'; children: ReactNode }) {
  const cls = {
    info: 'border-rosa-borde bg-rosa-suave text-ciruela',
    warn: 'border-amber-300 bg-amber-50 text-amber-900',
    error: 'border-alerta bg-alerta-suave text-alerta',
  }[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>
      {children}
    </div>
  );
}

export function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([type.includes('csv') ? '﻿' + text : text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
