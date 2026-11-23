/**
 * Cálculo de días hábiles para vacaciones conforme a la política de Bloobit:
 *
 *   • Lunes–Viernes cuentan 1 día.
 *   • Sábado y domingo cuentan 0.
 *   • Días de descanso obligatorio (LFT Art. 74) cuentan 0 cuando caen en L–V.
 *   • 24 y 31 de diciembre cuentan 0.5 (jornada de medio día en Bloobit).
 *
 * Si Bloobit decide sumar días festivos adicionales (jueves/viernes santo,
 * 2 nov, 12 dic, etc.), agrégalos a FESTIVOS_EXTRA_FIJOS o a la lista móvil.
 */

/** Festivos oficiales con fecha fija (LFT Art. 74). */
const FESTIVOS_FIJOS = [
  { mes: 1,  dia: 1,  nombre: 'Año Nuevo' },
  { mes: 5,  dia: 1,  nombre: 'Día del Trabajo' },
  { mes: 9,  dia: 16, nombre: 'Día de la Independencia' },
  { mes: 12, dia: 25, nombre: 'Navidad' },
];

/**
 * Festivos "móviles" por año — los que caen en un N-ésimo lunes de un mes.
 * LFT Art. 74 fracciones II, III y VI (desde reformas 2006 y 2010).
 */
function festivosMovilesDelAño(año) {
  // Día de la Constitución: primer lunes de febrero
  const feb = primerLunesDelMes(año, 2);
  // Natalicio Benito Juárez: tercer lunes de marzo
  const mar = nLunesDelMes(año, 3, 3);
  // Revolución Mexicana: tercer lunes de noviembre
  const nov = nLunesDelMes(año, 11, 3);
  return [
    { date: feb, nombre: 'Día de la Constitución' },
    { date: mar, nombre: 'Natalicio de Benito Juárez' },
    { date: nov, nombre: 'Día de la Revolución Mexicana' },
  ];
}

function primerLunesDelMes(año, mes) {
  return nLunesDelMes(año, mes, 1);
}

function nLunesDelMes(año, mes, n) {
  const d = new Date(año, mes - 1, 1);
  const offset = (8 - d.getDay()) % 7; // días hasta el primer lunes
  d.setDate(1 + offset + (n - 1) * 7);
  return d;
}

/** Set de festivos (claves "YYYY-MM-DD") para un rango de años dado. */
function festivosDelRango(desde, hasta) {
  const set = new Set();
  for (let año = desde.getFullYear(); año <= hasta.getFullYear(); año++) {
    for (const f of FESTIVOS_FIJOS) {
      set.add(iso(new Date(año, f.mes - 1, f.dia)));
    }
    for (const f of festivosMovilesDelAño(año)) {
      set.add(iso(f.date));
    }
  }
  return set;
}

function iso(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Clasifica UNA fecha y devuelve los días hábiles que vale.
 *   0    si es sábado, domingo o festivo oficial
 *   0.5  si es 24 o 31 de diciembre (en L–V, no festivo)
 *   1    si es L–V ordinario
 */
export function valorDiaHabil(fechaISO, festivos = null) {
  const d = new Date(fechaISO + 'T00:00:00');
  if (isNaN(d)) return 0;

  const dow = d.getDay();              // 0 = dom, 6 = sáb
  if (dow === 0 || dow === 6) return 0;

  const key = iso(d);
  const set = festivos || festivosDelRango(d, d);
  if (set.has(key)) return 0;

  // Medio día: 24 y 31 de diciembre
  if (d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 31)) {
    return 0.5;
  }

  return 1;
}

/**
 * Suma los días hábiles entre dos fechas inclusive, con las reglas de arriba.
 * Devuelve el total (puede ser 0.5, 1.5, 7.5, etc.).
 */
export function diasHabilesEntre(inicio, fin) {
  if (!inicio || !fin) return 0;
  const a = new Date(inicio + 'T00:00:00');
  const b = new Date(fin + 'T00:00:00');
  if (isNaN(a) || isNaN(b) || b < a) return 0;

  const festivos = festivosDelRango(a, b);
  let total = 0;
  const cur = new Date(a);
  while (cur <= b) {
    total += valorDiaHabil(iso(cur), festivos);
    cur.setDate(cur.getDate() + 1);
  }
  return total;
}
