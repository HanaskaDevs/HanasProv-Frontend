import { useMemo, useState } from 'react';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';
import Button from '../../../shared/components/Button';
import Spinner from '../../../shared/components/Spinner';
import type { DocumentoEnCola } from '../types';
import { fechaCorta, normalizar } from '../utils/formato';
import { Casilla, ChipEspera, ListaVacia, PieDeLista } from './piezas';
import { ChipSugerenciaHana } from './LecturaHana';

const POR_PAGINA = 25;

/**
 * Todos los documentos sin calificar, de todos los proveedores, del más
 * antiguo al más nuevo. Desde acá se entra al modo de revisión (uno tras
 * otro, con el PDF a la vista) o se aprueban varios de una vez.
 */
export default function PestanaDocumentos({
  documentos,
  cargando,
  incluirSinRegistrar,
  sinRegistrar,
  onCambiarIncluir,
  onRevisar,
  onAprobar,
}: {
  documentos: DocumentoEnCola[] | undefined;
  cargando: boolean;
  incluirSinRegistrar: boolean;
  /** Cuántos documentos hay de proveedores que todavía no registraron su documentación. */
  sinRegistrar: number;
  onCambiarIncluir: (incluir: boolean) => void;
  onRevisar: (lista: DocumentoEnCola[], indice: number) => void;
  onAprobar: (documentos: DocumentoEnCola[]) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());

  const tipos = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const d of documentos ?? []) conteo.set(d.tipo, (conteo.get(d.tipo) ?? 0) + 1);
    return [...conteo.entries()].sort((a, b) => b[1] - a[1]);
  }, [documentos]);

  const filtrados = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    return (documentos ?? []).filter((d) => {
      if (tipo && d.tipo !== tipo) return false;
      if (!texto) return true;
      return normalizar(d.proveedor).includes(texto) || (d.ruc ?? '').toLowerCase().includes(texto) || normalizar(d.tipo).includes(texto);
    });
  }, [documentos, busqueda, tipo]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const inicio = (paginaSegura - 1) * POR_PAGINA;
  const visibles = filtrados.slice(inicio, inicio + POR_PAGINA);

  // Solo cuenta lo que sigue en la lista: lo ya aprobado desaparece de ella.
  const seleccionados = useMemo(
    () => (documentos ?? []).filter((d) => seleccion.has(d.id_documento_proveedor) && !d.bloqueo),
    [documentos, seleccion]
  );

  const aprobables = filtrados.filter((d) => !d.bloqueo);
  const todosMarcados = aprobables.length > 0 && aprobables.every((d) => seleccion.has(d.id_documento_proveedor));

  const marcar = (id: number, marcada: boolean) =>
    setSeleccion((previa) => {
      const nueva = new Set(previa);
      if (marcada) nueva.add(id);
      else nueva.delete(id);
      return nueva;
    });

  const marcarTodos = (marcada: boolean) =>
    setSeleccion((previa) => {
      const nueva = new Set(previa);
      for (const d of aprobables) {
        if (marcada) nueva.add(d.id_documento_proveedor);
        else nueva.delete(d.id_documento_proveedor);
      }
      return nueva;
    });

  if (cargando && !documentos) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-brand-900/8 px-4 py-3">
        <select
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value);
            setPagina(1);
          }}
          className="rounded-md border border-brand-900/15 bg-white px-2.5 py-1.5 text-xs text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-700"
          aria-label="Tipo de documento"
        >
          <option value="">Todos los tipos ({documentos?.length ?? 0})</option>
          {tipos.map(([nombre, cantidad]) => (
            <option key={nombre} value={nombre}>
              {nombre} ({cantidad})
            </option>
          ))}
        </select>

        {(sinRegistrar > 0 || incluirSinRegistrar) && (
          <label
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-brand-900/70"
            title="Mientras no registran su documentación, los proveedores todavía pueden cambiar estos archivos"
          >
            <input
              type="checkbox"
              checked={incluirSinRegistrar}
              onChange={(e) => {
                onCambiarIncluir(e.target.checked);
                setPagina(1);
              }}
              className="h-3.5 w-3.5 accent-brand-700"
            />
            Incluir los {sinRegistrar} de quienes aún no registran su documentación
          </label>
        )}

        <BarraBusqueda
          valor={busqueda}
          onCambiar={(v) => {
            setBusqueda(v);
            setPagina(1);
          }}
          placeholder="Buscar proveedor, RUC o documento"
          className="ml-auto !max-w-[17rem] !py-1.5"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-brand-900/8 bg-brand-200/15 px-4 py-2.5">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-900">
          <Casilla marcada={todosMarcados} onCambiar={marcarTodos} deshabilitada={aprobables.length === 0} titulo="Seleccionar todos los de la lista" />
          {seleccionados.length > 0 ? `${seleccionados.length} seleccionados` : `Seleccionar los ${aprobables.length} que se pueden aprobar`}
        </label>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {seleccionados.length > 0 && (
            <>
              <button onClick={() => setSeleccion(new Set())} className="text-xs text-brand-900/55 underline-offset-2 hover:underline">
                Quitar selección
              </button>
              <Button variant="secondary" className="!py-1.5 !text-xs" onClick={() => onRevisar(seleccionados, 0)}>
                Revisar seleccionados
              </Button>
              <Button className="!py-1.5 !text-xs" onClick={() => onAprobar(seleccionados)}>
                Aprobar {seleccionados.length}
              </Button>
            </>
          )}
          {seleccionados.length === 0 && filtrados.length > 0 && (
            <Button className="!py-1.5 !text-xs" onClick={() => onRevisar(filtrados, 0)}>
              Revisar uno tras otro
            </Button>
          )}
        </div>
      </div>

      {filtrados.length === 0 ? (
        <ListaVacia titulo={(documentos?.length ?? 0) === 0 ? 'No hay documentos esperando revisión' : 'Ningún documento coincide'}>
          {(documentos?.length ?? 0) === 0
            ? 'Cuando un proveedor registre su documentación, aparecerá acá.'
            : 'Prueba con otro tipo de documento o borra la búsqueda.'}
        </ListaVacia>
      ) : (
        <ul className="divide-y divide-brand-900/8">
          {visibles.map((d, i) => (
            <li
              key={d.id_documento_proveedor}
              onClick={() => onRevisar(filtrados, inicio + i)}
              className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 transition-colors hover:bg-brand-900/[0.025] lg:grid-cols-[auto_4.5rem_minmax(0,1.3fr)_minmax(0,1fr)_auto]"
            >
              <Casilla
                marcada={seleccion.has(d.id_documento_proveedor)}
                onCambiar={(m) => marcar(d.id_documento_proveedor, m)}
                deshabilitada={d.bloqueo !== null}
                titulo={
                  d.bloqueo === 'falta_fecha'
                    ? 'Primero hay que indicar su fecha de caducidad'
                    : d.bloqueo === 'vencido'
                      ? 'Está vencido: no se puede aprobar'
                      : 'Seleccionar'
                }
              />

              <ChipEspera dias={d.dias_espera} className="hidden justify-self-start lg:inline-flex" />

              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-brand-900" title={d.proveedor}>
                  {d.proveedor}
                </p>
                <p className="truncate text-[11px] text-brand-900/50">
                  <span className="lg:hidden">Espera {d.dias_espera <= 0 ? 'desde hoy' : `hace ${d.dias_espera} d`} · </span>
                  {d.ruc ?? 'Sin RUC'}
                  {d.proveedor_aprobado && <span className="text-emerald-700"> · Proveedor aprobado</span>}
                  {!d.documentacion_registrada && <span> · Aún no registra su documentación</span>}
                </p>
              </div>

              <div className="col-span-2 col-start-2 min-w-0 lg:col-span-1 lg:col-start-auto">
                <p className="truncate text-sm text-brand-900" title={d.tipo}>
                  {d.tipo}
                </p>
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-brand-900/50">
                  {d.fecha_caducidad && <span>Vence {fechaCorta(d.fecha_caducidad)}</span>}
                  {d.bloqueo === 'falta_fecha' && <Marca tono="amber">Falta la fecha de caducidad</Marca>}
                  {d.bloqueo === 'vencido' && <Marca tono="wine">Vencido</Marca>}
                  {d.lectura && <ChipSugerenciaHana lectura={d.lectura} />}
                </p>
              </div>

              <span className="row-start-1 col-start-3 text-brand-900/30 lg:col-start-auto lg:row-start-auto" aria-hidden>
                ›
              </span>
            </li>
          ))}
        </ul>
      )}

      <PieDeLista pagina={paginaSegura} porPagina={POR_PAGINA} total={filtrados.length} onCambiar={setPagina} />
    </div>
  );
}

function Marca({ tono, children }: { tono: 'amber' | 'wine'; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-px text-[10.5px] font-semibold ${
        tono === 'amber' ? 'bg-amber-100 text-amber-800' : 'bg-brand-wine/10 text-brand-wine'
      }`}
    >
      {children}
    </span>
  );
}
