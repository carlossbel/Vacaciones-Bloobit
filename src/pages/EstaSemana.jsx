import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCollection } from '../hooks/useCollection';
import { fmtDate } from '../lib/format';

// Devuelve [inicio, fin] (ambos inclusive, lunes a domingo) de la semana
// que contiene a baseDate. Se usa Lunes como primer día (convención MX).
function semanaDe(baseDate) {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  const dow = d.getDay();              // 0=dom, 1=lun, ..., 6=sáb
  const offsetLun = (dow + 6) % 7;     // días desde lunes
  const lunes = new Date(d);
  lunes.setDate(d.getDate() - offsetLun);
  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);
  return [lunes, domingo];
}

function sumarSemanas(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + 7 * n);
  return r;
}

const toISO = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};

const parseD = (s) => (s ? new Date(s + 'T00:00:00') : null);

// Un registro "cae" en la semana si su rango [inicio, fin] se interseca
// con la semana [a, b]. Esto captura también vacaciones largas que atraviesan
// varias semanas.
function seIntersectaConSemana(reg, a, b) {
  const ri = parseD(reg.inicio);
  const rf = parseD(reg.fin) || ri;
  if (!ri) return false;
  return ri <= b && rf >= a;
}

export default function EstaSemana() {
  const { data: historial, loading } = useCollection('historial');
  const { data: empleados } = useCollection('empleados', 'no');
  const navigate = useNavigate();

  const bloques = useMemo(() => {
    const hoy = new Date();
    return [
      { titulo: 'Esta semana',       delta: 0, destacado: true  },
      { titulo: 'La próxima semana', delta: 1, destacado: false },
      { titulo: 'En dos semanas',    delta: 2, destacado: false },
      { titulo: 'En tres semanas',   delta: 3, destacado: false },
    ].map((b) => {
      const base = sumarSemanas(hoy, b.delta);
      const [a, z] = semanaDe(base);
      const regs = historial
        .filter((r) => seIntersectaConSemana(r, a, z))
        .sort((x, y) => (x.inicio || '').localeCompare(y.inicio || ''));
      // Agrupar por colaborador para no repetir nombre si tomó varios
      const porColab = new Map();
      for (const r of regs) {
        const prev = porColab.get(r.nombre) || { nombre: r.nombre, regs: [], dias: 0 };
        prev.regs.push(r);
        prev.dias += Number(r.dias) || 0;
        porColab.set(r.nombre, prev);
      }
      return {
        ...b,
        semana: { a, z },
        porColab: [...porColab.values()].sort((x, y) => x.nombre.localeCompare(y.nombre)),
        totalDias: regs.reduce((s, r) => s + (Number(r.dias) || 0), 0),
        totalRegs: regs.length,
      };
    });
  }, [historial]);

  // Resumen estadístico de la semana actual para el KPI top
  const semanaActual = bloques[0];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-[22px] mb-1">Esta semana</h2>
        <p className="text-ink-faint text-[13px]">
          Quién está o estará de vacaciones. Se muestran también las próximas tres semanas
          para que puedas planear.
        </p>
      </div>

      {/* KPI de la semana actual */}
      <section
        className="border border-rule p-5 bg-paper"
        style={{
          borderLeftWidth: 4,
          borderLeftColor: 'var(--c-accent)',
        }}
      >
        <div className="flex items-baseline gap-4 flex-wrap">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-ink-faint font-semibold">
              Semana en curso
            </div>
            <div className="font-mono text-[13px] text-ink-soft">
              {fmtDate(semanaActual?.semana.a)} – {fmtDate(semanaActual?.semana.z)}
            </div>
          </div>
          <div className="ml-auto flex items-baseline gap-5">
            <div>
              <div className="font-serif font-semibold text-[32px] leading-none text-accent">
                {semanaActual?.porColab.length ?? 0}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-ink-faint">
                colaborador{semanaActual?.porColab.length === 1 ? '' : 'es'}
              </div>
            </div>
            <div>
              <div className="font-serif font-semibold text-[32px] leading-none text-ink">
                {semanaActual?.totalDias ?? 0}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-ink-faint">
                día{semanaActual?.totalDias === 1 ? '' : 's'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="text-center text-ink-faint py-8">Cargando…</div>
      ) : (
        bloques.map((b) => (
          <BloqueSemana
            key={b.delta}
            bloque={b}
            onEmpleadoClick={(nombre) =>
              navigate(`/kardex?e=${encodeURIComponent(nombre)}`)
            }
          />
        ))
      )}
    </div>
  );
}

function BloqueSemana({ bloque, onEmpleadoClick }) {
  const { titulo, semana, porColab, destacado } = bloque;

  return (
    <section>
      <div className="flex items-baseline justify-between mb-2 pb-1.5 border-b border-rule-strong">
        <h3 className={`font-serif ${destacado ? 'text-[18px]' : 'text-[16px] text-ink-soft'}`}>
          {titulo}
        </h3>
        <span className="text-[11px] text-ink-faint font-mono">
          {fmtDate(semana.a)} – {fmtDate(semana.z)}
        </span>
      </div>

      {porColab.length === 0 ? (
        <p className="text-[12.5px] text-ink-faint italic py-2">
          Nadie tiene vacaciones capturadas en esta semana.
        </p>
      ) : (
        <div className="grid gap-2">
          {porColab.map((c) => (
            <button
              key={c.nombre}
              onClick={() => onEmpleadoClick(c.nombre)}
              className="text-left bg-paper border border-rule px-3 py-2 hover:bg-paper-head transition-colors"
            >
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <div className="font-serif font-semibold text-[14px]">
                  {c.nombre}
                </div>
                <div className="text-[11px] text-ink-faint font-mono">
                  {c.dias} día{c.dias === 1 ? '' : 's'} total
                </div>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
                {c.regs.map((r, i) => (
                  <div key={r.id || i} className="text-[12px] text-ink-soft font-mono">
                    <span className="text-ink">{fmtDate(r.inicio)}</span>
                    {r.inicio !== r.fin && (
                      <>
                        <span className="text-ink-faint"> → </span>
                        <span className="text-ink">{fmtDate(r.fin)}</span>
                      </>
                    )}
                    <span className="text-ink-faint"> ({r.dias} día{r.dias === 1 ? '' : 's'})</span>
                    {r.notas && (
                      <span className="ml-2 text-[10.5px] uppercase tracking-wider text-ink-faint">
                        · {r.notas}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
