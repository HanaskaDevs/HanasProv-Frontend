import { useMemo, useState } from 'react';
import Avatar from '../../../shared/components/Avatar';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';
import type { PermisosCentro, ProveedorPorAprobar } from '../types';
import { normalizar } from '../utils/formato';
import { ChipEspera, ListaVacia, PasosProveedor, PastillaFiltro, PieDeLista } from './piezas';

const POR_PAGINA = 15;

/**
 * Filtros de la lista (28-dic-2026, pedido del usuario: "Esperan primera
 * revisión" y "Esperan al proveedor" no se entendían). Ahora cada uno dice
 * QUÉ hay que revisar, y "Aprobados" reemplaza a "Solo los que ya nos venden".
 */
type Filtro = 'todos' | 'listos' | 'documentos' | 'productos' | 'aprobados';

const tieneDocumentosPorRevisar = (p: ProveedorPorAprobar) =>
  p.conteos.documentos_por_revisar > 0 && p.pasos.documentos !== 'sin_registrar';
const tieneProductosPorRevisar = (p: ProveedorPorAprobar) =>
  p.conteos.productos_en_calidad + p.conteos.productos_en_compras > 0;

const FILTROS: { valor: Filtro; etiqueta: string; ayuda: string }[] = [
  { valor: 'todos', etiqueta: 'Por aprobar', ayuda: 'Todos los proveedores que todavía no están aprobados.' },
  {
    valor: 'listos',
    etiqueta: 'Listos para revisar',
    ayuda: 'Quedan aprobados solo con revisar lo que ya enviaron: no hay que esperar nada del proveedor.',
  },
  {
    valor: 'documentos',
    etiqueta: 'Revisión de documentos',
    ayuda: 'Enviaron documentos que todavía nadie revisó.',
  },
  {
    valor: 'productos',
    etiqueta: 'Revisión de productos',
    ayuda: 'Tienen productos esperando revisión de Compras o de Calidad.',
  },
  {
    valor: 'aprobados',
    etiqueta: 'Aprobados',
    ayuda: 'Proveedores ya aprobados. Si renuevan un documento o suben un producto, aparece aquí para revisarlo.',
  },
];

/**
 * Los proveedores por aprobar, ordenados por lo cerca que está cada uno:
 * primero el que queda aprobado con menos revisiones. Cada fila dice qué le
 * falta y abre directo ese trabajo.
 */
export default function PestanaProveedores({
  proveedores,
  aprobados,
  permisos,
  ocupado,
  onFicha,
  onDocumentos,
  onProductos,
}: {
  proveedores: ProveedorPorAprobar[];
  aprobados: ProveedorPorAprobar[];
  permisos: PermisosCentro;
  /** Id del proveedor cuya cola se está abriendo. */
  ocupado: number | null;
  onFicha: (proveedor: ProveedorPorAprobar) => void;
  onDocumentos: (proveedor: ProveedorPorAprobar) => void;
  onProductos: (proveedor: ProveedorPorAprobar) => void;
}) {
  const conteos = useMemo<Record<Filtro, number>>(
    () => ({
      todos: proveedores.length,
      listos: proveedores.filter((p) => p.turno === 'revision').length,
      documentos: proveedores.filter(tieneDocumentosPorRevisar).length,
      productos: proveedores.filter(tieneProductosPorRevisar).length,
      aprobados: aprobados.length,
    }),
    [proveedores, aprobados]
  );
  const [filtro, setFiltro] = useState<Filtro>(conteos.listos > 0 ? 'listos' : 'todos');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);

  const filtrados = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    const base =
      filtro === 'aprobados'
        ? aprobados
        : proveedores.filter((p) => {
            if (filtro === 'listos') return p.turno === 'revision';
            if (filtro === 'documentos') return tieneDocumentosPorRevisar(p);
            if (filtro === 'productos') return tieneProductosPorRevisar(p);
            return true;
          });
    return base.filter((p) => {
      if (!texto) return true;
      return (
        normalizar(p.proveedor).includes(texto) ||
        normalizar(p.nombre_comercial).includes(texto) ||
        (p.ruc ?? '').toLowerCase().includes(texto)
      );
    });
  }, [proveedores, aprobados, filtro, busqueda]);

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
        {FILTROS.map(({ valor, etiqueta }) => (
          <PastillaFiltro key={valor} activa={filtro === valor} onClick={() => cambiar(setFiltro)(valor)} cantidad={conteos[valor]}>
            {etiqueta}
          </PastillaFiltro>
        ))}
        <BarraBusqueda
          valor={busqueda}
          onCambiar={cambiar(setBusqueda)}
          placeholder="Buscar proveedor o RUC"
          className="ml-auto !max-w-[16rem] !py-1.5"
        />
      </div>

      <p className="border-b border-brand-900/8 bg-brand-900/[0.02] px-4 py-2 text-xs text-brand-900/60">
        {FILTROS.find((f) => f.valor === filtro)?.ayuda}
      </p>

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
                    {filtro === 'aprobados' && (
                      <span className="inline-flex items-center rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                        Aprobado
                      </span>
                    )}
                    {filtro !== 'aprobados' && p.alcanzable && p.revisiones_para_aprobar !== null && (
                      <span className="inline-flex items-center rounded-md bg-brand-900 px-1.5 py-0.5 text-[11px] font-semibold text-brand-yellow">
                        {p.revisiones_para_aprobar === 1 ? 'A 1 revisión' : `A ${p.revisiones_para_aprobar} revisiones`}
                      </span>
                    )}
                    <PasosProveedor pasos={p.pasos} />
                  </div>
                  <p className="mt-1 text-xs text-brand-900/65">
                    {p.falta_revision.length > 0 && <span className="text-brand-900">{p.falta_revision.join(' · ')}</span>}
                    {/* Al aprobado no le falta nada para quedar aprobado: solo se
                        muestra lo que tenga esperando revisión. */}
                    {filtro === 'aprobados' && p.falta_revision.length === 0 && <span>Nada pendiente de revisión.</span>}
                    {filtro !== 'aprobados' && p.falta_revision.length > 0 && p.falta_proveedor.length > 0 && (
                      <span className="text-brand-900/30"> — </span>
                    )}
                    {filtro !== 'aprobados' && p.falta_proveedor.length > 0 && (
                      <span>Del proveedor: {p.falta_proveedor.join(' · ').toLowerCase()}</span>
                    )}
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
