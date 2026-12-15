import { useMemo, useState } from 'react';
import Avatar from '../../../shared/components/Avatar';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';
import Spinner from '../../../shared/components/Spinner';
import type { FichaEnCola } from '../types';
import { normalizar } from '../utils/formato';
import { ChipEspera, ListaVacia, PieDeLista } from './piezas';

const POR_PAGINA = 20;

/**
 * Fichas completas que nadie calificó todavía, de la más antigua a la más
 * nueva. Al elegir una se abre la misma pantalla de calificación de siempre.
 */
export default function PestanaFichas({
  fichas,
  cargando,
  onCalificar,
}: {
  fichas: FichaEnCola[] | undefined;
  cargando: boolean;
  onCalificar: (ficha: FichaEnCola) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);

  const filtradas = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    if (!texto) return fichas ?? [];
    return (fichas ?? []).filter(
      (f) =>
        normalizar(f.proveedor).includes(texto) ||
        normalizar(f.nombre_comercial).includes(texto) ||
        (f.ruc ?? '').toLowerCase().includes(texto)
    );
  }, [fichas, busqueda]);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const visibles = filtradas.slice((paginaSegura - 1) * POR_PAGINA, paginaSegura * POR_PAGINA);

  if (cargando && !fichas) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-brand-900/8 px-4 py-3">
        <p className="text-xs text-brand-900/60">
          Fichas que el proveedor ya completó y envió a revisión. La que más lleva esperando va primero.
        </p>
        <BarraBusqueda
          valor={busqueda}
          onCambiar={(v) => {
            setBusqueda(v);
            setPagina(1);
          }}
          placeholder="Buscar proveedor o RUC"
          className="ml-auto !max-w-[16rem] !py-1.5"
        />
      </div>

      {filtradas.length === 0 ? (
        <ListaVacia titulo={(fichas?.length ?? 0) === 0 ? 'No hay fichas esperando calificación' : 'Ninguna ficha coincide'}>
          {(fichas?.length ?? 0) === 0 ? 'Cuando un proveedor complete su ficha, aparecerá acá.' : 'Borra la búsqueda para verlas todas.'}
        </ListaVacia>
      ) : (
        <ul className="divide-y divide-brand-900/8">
          {visibles.map((f) => (
            <li
              key={f.id_proveedor}
              onClick={() => onCalificar(f)}
              className="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-brand-900/[0.025]"
            >
              <ChipEspera dias={f.dias_espera} className="w-[4.5rem] justify-center" />
              <Avatar nombre={f.proveedor} className="hidden h-8 w-8 shrink-0 sm:flex" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-brand-900" title={f.proveedor}>
                  {f.proveedor}
                </p>
                <p className="truncate text-[11px] text-brand-900/50">
                  {f.ruc ?? 'Sin RUC'}
                  {f.ciudad && ` · ${f.ciudad}`}
                  {f.correo && <span className="hidden md:inline"> · {f.correo}</span>}
                  {f.proveedor_aprobado && <span className="text-emerald-700"> · Proveedor aprobado</span>}
                </p>
              </div>
              <span className="shrink-0 rounded-md border border-brand-700/30 px-2.5 py-1.5 text-xs font-semibold text-brand-700">
                Calificar ficha ›
              </span>
            </li>
          ))}
        </ul>
      )}

      <PieDeLista pagina={paginaSegura} porPagina={POR_PAGINA} total={filtradas.length} onCambiar={setPagina} />
    </div>
  );
}
