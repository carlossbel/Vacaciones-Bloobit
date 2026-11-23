import { useEffect, useMemo, useState } from 'react';
import { collection, addDoc, updateDoc, doc, serverTimestamp, db, COL } from '../firebase';
import { useCollection } from '../hooks/useCollection';
import { useConfig } from '../hooks/useConfig';
import { calcularVacaciones } from '../lib/calc';
import { diasHabilesEntre } from '../lib/habiles';

export default function VacacionForm({ empleados, registro, onDone }) {
  const isEdit = Boolean(registro?.id);
  const [form, setForm] = useState({
    nombre: '',
    inicio: '',
    fin: '',
    dias: '',
    medioDia: false,   // marca "medio día" cuando inicio === fin
    notas: 'RH',
  });
  const [autoDias, setAutoDias] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const { data: historial } = useCollection('historial');
  const { config } = useConfig();
  const calcSel = useMemo(() => {
    const emp = empleados.find((e) => e.nombre === form.nombre);
    if (!emp) return null;
    return calcularVacaciones(emp, config.corte, historial);
  }, [form.nombre, empleados, historial, config.corte]);

  const diasPrevios = isEdit ? Number(registro?.dias) || 0 : 0;
  const tomableEfectivo = calcSel ? calcSel.tomable + diasPrevios : null;
  const excede =
    tomableEfectivo !== null && Number(form.dias) > tomableEfectivo;

  useEffect(() => {
    if (registro) {
      const esMedio = Number(registro.dias) === 0.5 && registro.inicio === registro.fin;
      setForm({
        nombre: registro.nombre ?? '',
        inicio: registro.inicio ?? '',
        fin: registro.fin ?? '',
        dias: registro.dias ?? '',
        medioDia: esMedio,
        notas: registro.notas ?? 'RH',
      });
      setAutoDias(false);
    }
  }, [registro]);

  // Recalcula días cuando cambian las fechas o se activa medio día
  useEffect(() => {
    if (!autoDias) return;

    if (form.medioDia && form.inicio) {
      setForm((f) => ({ ...f, fin: f.inicio, dias: 0.5 }));
      return;
    }
    if (form.inicio && form.fin) {
      const h = diasHabilesEntre(form.inicio, form.fin);
      setForm((f) => ({ ...f, dias: h }));
    }
  }, [form.inicio, form.fin, form.medioDia, autoDias]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        nombre: form.nombre,
        inicio: form.inicio,
        fin: form.fin,
        dias: Number(form.dias),
        notas: form.notas,
        updatedAt: serverTimestamp(),
      };
      if (isEdit) {
        await updateDoc(doc(db, COL.historial, registro.id), payload);
      } else {
        payload.createdAt = serverTimestamp();
        await addDoc(collection(db, COL.historial), payload);
      }
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label">Colaborador</label>
        <select
          required
          className="select w-full"
          value={form.nombre}
          onChange={(e) => set('nombre', e.target.value)}
        >
          <option value="">— selecciona —</option>
          {empleados.map((e) => (
            <option key={e.id} value={e.nombre}>{e.nombre}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            checked={form.medioDia}
            onChange={(e) => {
              const v = e.target.checked;
              setAutoDias(true);
              setForm((f) => ({
                ...f,
                medioDia: v,
                // si prende medio día y hay fecha inicial, igualar fin
                fin: v && f.inicio ? f.inicio : f.fin,
              }));
            }}
          />
          <span>Medio día (misma fecha inicial y final, cuenta 0.5)</span>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Fecha inicial</label>
          <input
            type="date" required
            className="input w-full font-mono"
            value={form.inicio}
            onChange={(e) => {
              const v = e.target.value;
              setForm((f) => ({ ...f, inicio: v, fin: f.medioDia ? v : f.fin }));
            }}
          />
        </div>
        <div>
          <label className="label">Fecha final</label>
          <input
            type="date" required
            className="input w-full font-mono"
            value={form.fin}
            disabled={form.medioDia}
            onChange={(e) => set('fin', e.target.value)}
          />
        </div>
      </div>

      <div>
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="label">Días (laborables)</label>
            <input
              type="number" min="0" step="0.5" required
              className="input w-full font-mono"
              value={form.dias}
              onChange={(e) => { set('dias', e.target.value); setAutoDias(false); }}
            />
          </div>
          <label className="flex items-center gap-1.5 text-xs text-ink-soft pb-2">
            <input
              type="checkbox"
              checked={autoDias}
              onChange={(e) => setAutoDias(e.target.checked)}
            />
            Calcular auto
          </label>
        </div>
        <p className="text-[11px] text-ink-faint mt-1">
          No cuenta sábado, domingo ni festivos oficiales LFT. 24 y 31 de diciembre valen 0.5.
        </p>
      </div>

      <div>
        <label className="label">Origen / notas</label>
        <input
          type="text"
          className="input w-full"
          value={form.notas}
          onChange={(e) => set('notas', e.target.value)}
          placeholder="RH, Histórico (CONTPAQi), etc."
        />
      </div>

      {calcSel && (
        <div
          className="text-xs border p-2"
          style={{
            background: excede
              ? 'color-mix(in srgb, var(--c-bad) 10%, var(--c-paper))'
              : 'var(--c-paper-head)',
            borderColor: excede ? 'var(--c-bad)' : 'var(--c-rule)',
            color: excede ? 'var(--c-bad)' : 'var(--c-ink-soft)',
          }}
        >
          <strong>Tomable hoy:</strong>{' '}
          <span className="font-mono">{tomableEfectivo}</span> día(s).
          {excede && (
            <div className="mt-1">
              ⚠ Está intentando capturar <strong>{form.dias}</strong> día(s), más de los
              tomables. Esto le dejará un saldo negativo (prestado del año en curso).
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="text-bad text-xs border border-bad p-2" style={{background:'color-mix(in srgb, var(--c-bad) 10%, var(--c-paper))'}}>{error}</div>
      )}
      <div className="flex gap-2 justify-end pt-2 border-t border-rule-soft">
        <button type="button" className="btn-ghost" onClick={() => onDone?.()}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? 'Guardando...' : (isEdit ? 'Actualizar' : 'Registrar')}
        </button>
      </div>
    </form>
  );
}
