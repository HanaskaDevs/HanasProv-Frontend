import { useMemo, useState } from 'react';
import Avatar from '../../../shared/components/Avatar';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';
import type { PermisosCentro, ProveedorPorAprobar, Turno } from '../types';
import { normalizar } from '../utils/formato';
import { ChipEspera, ListaVacia, PasosProveedor, PastillaFiltro, PieDeLista } from './piezas';

const POR_PAGINA = 15;

const TURNOS: { valor: Turno; etiqueta: string }[] = [
  { valor: 'revision', etiqueta: 'Listos para revisar' },
  { valor: 'compras', etiqueta: 'Esperan primera revisión' },
  { valor: 'proveedor', etiqueta: 'Esperan al proveedor' },
];

/**
 * Los proveedores por aprobar, ordenados por lo cerca que está cada uno:
 * primero el que queda aprobado con menos revisiones. Cada fila dice qué le
 * falta y abre directo ese trabajo.
 */
export default function PestanaProveedores({
  proveedores,
  permisos,
  conteoTurnos,
  ocupado,
  onFicha,
  onDocumentos,
  onProductos,
}: {
  proveedores: ProveedorPorAprobar[];
  permisos: PermisosCentro;
  conteoTurnos: Record<Turno, number>;
  /** Id del proveedor cuya cola se está abriendo. */
  ocupado: number | null;
  onFicha: (proveedor: ProveedorPorAprobar) => void;
  onDocumentos: (proveedor: ProveedorPorAprobar) => void;
  onProductos: (proveedor: ProveedorPorAprobar) => void;
}) {
  const [turno, setTurno] = useState<Turno | null>(conteoTurnos.revision > 0 ? 'revision' : null);
  const [busqueda, setBusqueda] = useState('');
  const [soloConPedidos, setSoloConPedidos] = useState(false);
  const [pagina, setPagina] = useState(1);

  const filtrados = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    return proveedores.filter((p) => {
      if (turno && p.turno !== turno) return false;
      if (soloConPedidos && p.pedidos_90_dias === 0) return false;
      if (!texto) return true;
      return (
        normalizar(p.proveedor).includes(texto) ||
        normalizar(p.nombre_comercial).includes(texto) ||
        (p.ruc ?? '').toLowerCase().includes(texto)
      );
    });
  }, [proveedores, turno, busqueda, soloConPedidos]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const visibles = filtrados.slice((paginaSegura - 1) * POR_PAGINA, paginaSegura * POR_PAGINA);

  const cambiar = <T,>(fijar: (valor: T) => void) => (valor: T) => {
    fijar(valor);
    setPagina(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-brand-900/8 px-4 py-3">
        <PastillaFiltro activa={turno === null} onClick={() => cambiar(setTurno)(null)} cantidad={proveedores.length}>
          Todos
        </PastillaFiltro>
        {TURNOS.map(({ valor, etiqueta }) => (
          <PastillaFiltro key={valor} activa={turno === valor} onClick={() => cambiar(setTurno)(valor)} cantidad={conteoTurnos[valor]}>
            {etiqueta}
          </PastillaFiltro>
        ))}
        <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-brand-900/70">
          <input
            type="checkbox"
            checked={soloConPedidos}
            onChange={(e) => cambiar(setSoloConPedidos)(e.target.checked)}
            className="h-3.5 w-3.5 accent-brand-700"
          />
          Solo los que ya nos venden
        </label>
        <BarraBusqueda
          valor={busqueda}
          onCambiar={cambiar(setBusqueda)}
          placeholder="Buscar proveedor o RUC"
          className="ml-auto !max-w-[16rem] !py-1.5"
        />
      </div>

      {filtrados.length === 0 ? (
        <ListaVacia titulo="Ningún proveedor coincide">Prueba con otro filtro o borra la búsqueda.</ListaVacia>
      ) : (
        <ul className="divide-y divide-brand-900/8">
          {visibles.map((p, i) => {
            const posicion = (paginaSegura - 1) * POR_PAGINA + i + 1;
            const puedeFicha = permisos.fichas && p.pasos.ficha === 'por_calificar';
            const puedeDocumentos =
              permisos.documentos && p.conteos.documentos_por_revisar > 0 && p.pasos.documentos !== 'sin_registrar';
            const puedeProductos = permisos.productos && p.conteos.productos_en_calidad > 0;
            const abriendo = ocupado === p.id_proveedor;

            return (
              <li key={p.id_proveedor} className="grid gap-x-4 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_4.75rem_19.5rem] lg:items-center">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 text-right text-xs font-semibold tabular-nums text-brand-900/35">{posicion}</span>
                  <Avatar nombre={p.proveedor} className="h-9 w-9 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-brand-900" title={p.proveedor}>
                      {p.proveedor}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-brand-900/50">
                      <span>{p.ruc ?? 'Sin RUC'}</span>
                      {p.ciudad && <span>· {p.ciudad}</span>}
                      {p.pedidos_90_dias > 0 && (
                        <span
                          className="font-medium text-emerald-700"
                          title={`${p.pedidos_90_dias} pedidos en los últimos 90 días`}
                        >
                          · Ya nos vende
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="min-w-0 pl-9 lg:pl-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.alcanzable && p.revisiones_para_aprobar !== null && (
                      <span className="inline-flex items-center rounded-md bg-brand-900 px-1.5 py-0.5 text-[11px] font-semibold text-brand-yellow">
                        {p.revisiones_para_aprobar === 1 ? 'A 1 revisión' : `A ${p.revisiones_para_aprobar} revisiones`}
                      </span>
                    )}
                    <PasosProveedor pasos={p.pasos} />
                  </div>
                  <p className="mt-1 text-xs text-brand-900/65">
                    {p.falta_revision.length > 0 && <span className="text-brand-900">{p.falta_revision.join(' · ')}</span>}
                    {p.falta_revision.length > 0 && p.falta_proveedor.length > 0 && <span className="text-brand-900/30"> — </span>}
                    {p.falta_proveedor.length > 0 && <span>Del proveedor: {p.falta_proveedor.join(' · ').toLowerCase()}</span>}
                  </p>
                </div>

                {/* En pantallas anchas el tiempo de espera y los botones son
                    dos columnas propias, para que queden alineados fila a fila. */}
                <div className="flex flex-wrap items-center gap-2 pl-9 lg:contents">
                  <div className="lg:justify-self-end">
                    <ChipEspera dias={p.dias_espera} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                    {puedeFicha && <Accion onClick={() => onFicha(p)}>Ficha</Accion>}
                    {puedeDocumentos && (
                      <Accion onClick={() => onDocumentos(p)} cargando={abriendo}>
                        {p.conteos.documentos_por_revisar === 1 ? '1 documento' : `${p.conteos.documentos_por_revisar} documentos`}
                      </Accion>
                    )}
                    {puedeProductos && (
                      <Accion onClick={() => onProductos(p)} cargando={abriendo}>
                        {p.conteos.productos_en_calidad === 1 ? '1 producto' : `${p.conteos.productos_en_calidad} productos`}
                      </Accion>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <PieDeLista pagina={paginaSegura} porPagina={POR_PAGINA} total={filtrados.length} onCambiar={setPagina} />
    </div>
  );
}

function Accion({ onClick, cargando = false, children }: { onClick: () => void; cargando?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={cargando}
      className="inline-flex items-center gap-1 rounded-md border border-brand-700/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-700 hover:bg-brand-700 hover:text-white disabled:opacity-50"
    >
      {children}
      <span aria-hidden>›</span>
    </button>
  );
}
