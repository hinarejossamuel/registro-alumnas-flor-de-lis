import { useRef, useState } from 'react';
import { useStore } from '../state/store';
import { APP_CONFIG } from '../config/courses';
import { STORAGE_KEY } from '../config/app';
import { makeBackup, validateBackup, type ValidationReport } from '../domain/backup';
import { Button, Confirm, Notice, downloadText } from './kit';

/** Pie de la demo: exportar copia JSON y validar una restauración antes de confirmarla (sin pantalla extra). */
export function Footer() {
  const { state, actor, restore, notify } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<(ValidationReport & { fileName: string }) | null>(null);
  const [confirm, setConfirm] = useState(false);
  const canRestore = actor.profile !== 'auditor';

  const exportJson = () => {
    if (!state) return;
    const now = new Date().toISOString();
    downloadText(`flordelis-cursos-copia-v${state.schemaVersion}-rev${state.revision}.json`, JSON.stringify(makeBackup(state, now), null, 2), 'application/json');
    notify('ok', `Copia JSON exportada (esquema v${state.schemaVersion}, revisión ${state.revision}).`);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setReport({ ...validateBackup(text, APP_CONFIG), fileName: file.name });
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <footer className="mt-12 border-t border-rosa-borde bg-white/70">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-titulo text-ciruela">Copia de seguridad</p>
            <p className="text-xs text-tinta-suave">
              Clave de almacenamiento: <code>{STORAGE_KEY}</code>
              {state && ` · esquema v${state.schemaVersion} · revisión ${state.revision}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={exportJson} disabled={!state}>
              Exportar copia JSON
            </Button>
            <Button onClick={() => fileRef.current?.click()} disabled={!canRestore}>
              Validar copia para restaurar
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Elegir copia JSON" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        </div>
        {!canRestore && <p className="mt-2 text-xs text-tinta-suave">El perfil Auditor puede exportar pero no restaurar.</p>}

        {report && (
          <div className="mt-4 space-y-3">
            {report.ok ? (
              <Notice kind="info">
                <strong>«{report.fileName}» es válida.</strong> {report.summary!.students} alumnas, {report.summary!.events} eventos, {report.summary!.commands} comandos,{' '}
                {report.summary!.proposals} propuestas, revisión {report.summary!.revision}
                {report.migratedFrom === 1 && '. Es una copia v1: se migrará a v2 conservando ids y cantidades'}. Todavía no se restauró nada.
              </Notice>
            ) : (
              <Notice kind="error">
                <strong>«{report.fileName}» se rechaza completa.</strong> No se restauró nada y tus datos actuales siguen intactos.
                <ul className="mt-2 list-disc pl-5">
                  {report.errors.slice(0, 8).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                  {report.errors.length > 8 && <li>…y {report.errors.length - 8} problemas más.</li>}
                </ul>
              </Notice>
            )}
            <div className="flex flex-wrap gap-2">
              {report.ok && (
                <Button variant="danger" onClick={() => setConfirm(true)}>
                  Restaurar esta copia
                </Button>
              )}
              <Button variant="ghost" onClick={() => setReport(null)}>
                Descartar
              </Button>
            </div>
          </div>
        )}

        <p className="mt-6 text-xs text-tinta-suave">
          Demo con datos sintéticos guardados solo en este navegador. La clave y los perfiles no son autenticación real. Clínica Dermatoestética Flor de Lis · Mar del Plata.
        </p>
      </div>

      <Confirm
        open={confirm}
        title="Restaurar copia"
        text="Se reemplazan todos los datos de esta app en este navegador por la copia validada. Te recomendamos exportar antes la copia actual."
        confirmLabel="Sí, restaurar"
        danger
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          if (!report?.snapshot) return;
          const r = restore(report.snapshot);
          setConfirm(false);
          if (r.ok) {
            notify('ok', 'Copia restaurada.');
            setReport(null);
          } else notify('error', r.error);
        }}
      />
    </footer>
  );
}
