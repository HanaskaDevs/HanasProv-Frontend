import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth';
import * as horariosEntregaApi from '../api/horariosEntregaApi';
import { CLASIFICACIONES, type ClasificacionHorario, type HorarioHoy } from '../types';
import Card from '../../../shared/components/Card';
import Button from '../../../shared/components/Button';
import Spinner from '../../../shared/components/Spinner';
import Modal from '../../../shared/components/Modal';
import RoleRoute from '../../../routes/RoleRoute';
import BadgeEstadoHorario from '../components/BadgeEstadoHorario';
import EtiquetaFueraPlanificacion from '../components/EtiquetaFueraPlanificacion';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';

/** Refresca solo: Atrasado/Rechazado/En_Recepcion/Recibido se calculan o
 *  llegan solos (SIGH), así que sin recargar la página el estado igual
 *  "avanza solo" cada vez que refresca. */
const INTERVALO_REFRESCO_MS = 20_000;

type TipoAccion = 'arribo' | 'solicitar-aprobacion' | 'salida' | 'deshacer-salida';

/** Estados en los que el proveedor ya está adentro: se le puede marcar la salida (22-dic-2026). */
const ESTADOS_CON_ARRIBO = ['Arribo', 'En_Recepcion', 'Recibido'];

/** Mínimo de letras para buscar: con una sola salen casi todos. */
const MINIMO_BUSQUEDA = 2;

/**
 * Sin orden de compra para hoy = no se le recibe nada (08-dic-2026, pedido del
 * usuario: "si no tiene pedido para hoy no debería salir cuando lo busca el
 * guardia"). No aparece ni en el buscador ni en la lista; tampoco tenía
 * botones (no se le marca arribo).
 */
function conPedidoHoy(h: HorarioHoy): boolean {
  return h.estado !== 'Sin_Pedido';
}

/** Sin tildes ni mayúsculas: "Pesquera" encuentra "PESQUERA", "Maria" encuentra "MARÍA". */
function normalizarTexto(texto: string | null | undefined): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Bodegas de las órdenes que el proveedor entrega hoy (04-dic-2026). */
function ChipsBodegas({ bodegas }: { bodegas?: string[] }) {
  if (!bodegas || bodegas.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {bodegas.map((b) => (
        <span key={b} className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-700/10 text-brand-800 whitespace-nowrap">
          {b}
        </span>
      ))}
    </span>
  );
}

interface AccionPendiente {
  tipo: TipoAccion;
  horario: HorarioHoy;
}

/** Botones "Marcar arribo" / "Solicitar aprobación" -> Guardia y Sistemas
 *  (pedido explícito del usuario, 27-ago-2026: "seguimiento de hoy solo
 *  Sistemas y el guardia"). Ya NO existe "Marcar entregado": En_Recepcion
 *  y Recibido llegan automáticos desde SIGH.
 *
 *  "Marcar salida" (22-dic-2026, pedido del usuario): cuando el proveedor ya
 *  llegó (arribo marcado o aprobado), esté o no recibido. Ya marcada, se ve
 *  la hora y "Deshacer salida" por si se marcó por error (solo hoy).
 */
function BotonesAccion({
  horario,
  onPedirConfirmacion,
  compacto,
}: {
  horario: HorarioHoy;
  onPedirConfirmacion: (accion: AccionPendiente) => void;
  compacto: boolean;
}) {
  const mostrarBotonArribo = horario.estado === 'Programado' || horario.estado === 'Atrasado';
  // Un pedido fuera de planificación no admite solicitud de aprobación
  // (19-nov-2026): pasados los 10 min de tolerancia ya no se registra.
  const fueraDePlan = horario.fuera_planificacion === true;
  const mostrarBotonSolicitar = horario.estado === 'Rechazado' && !horario.tiene_solicitud_pendiente && !fueraDePlan;
  const mostrarAvisoPendiente = horario.estado === 'Rechazado' && horario.tiene_solicitud_pendiente && !fueraDePlan;
  const mostrarAvisoSinTolerancia = horario.estado === 'Rechazado' && fueraDePlan;
  const mostrarBotonSalida = ESTADOS_CON_ARRIBO.includes(horario.estado) && !horario.hora_salida_real;
  const mostrarSalida = !!horario.hora_salida_real;

  if (
    !mostrarBotonArribo &&
    !mostrarBotonSolicitar &&
    !mostrarAvisoPendiente &&
    !mostrarAvisoSinTolerancia &&
    !mostrarBotonSalida &&
    !mostrarSalida
  ) {
    return null;
  }

  const claseBoton = compacto ? 'text-xs px-3 py-1.5' : 'text-sm px-4 min-h-11 w-full';

  return (
    <div className={compacto ? 'flex justify-end' : 'flex flex-col gap-2'}>
      {mostrarBotonArribo && (
        <Button className={claseBoton} onClick={() => onPedirConfirmacion({ tipo: 'arribo', horario })}>
          Marcar arribo
        </Button>
      )}
      {mostrarBotonSolicitar && (
        <Button
          variant="secondary"
          className={claseBoton}
          onClick={() => onPedirConfirmacion({ tipo: 'solicitar-aprobacion', horario })}
        >
          Solicitar aprobación
        </Button>
      )}
      {mostrarAvisoPendiente && (
        <span className="text-[11px] text-brand-900/50 italic">Esperando aprobación de Calidad…</span>
      )}
      {mostrarAvisoSinTolerancia && (
        <span className="text-[11px] text-red-700/80 italic">Pasó la tolerancia: no se registra el arribo</span>
      )}
      {mostrarBotonSalida && (
        <Button variant="secondary" className={claseBoton} onClick={() => onPedirConfirmacion({ tipo: 'salida', horario })}>
          Marcar salida
        </Button>
      )}
      {mostrarSalida && (
        <span className={compacto ? 'flex items-center gap-2' : 'flex items-center justify-between gap-2'}>
          <span className="text-xs text-brand-900/60">
            Salió a las <span className="font-semibold tabular-nums text-brand-900">{horario.hora_salida_real}</span>
          </span>
          <Button
            variant="ghost"
            className="text-xs px-2 py-1"
            onClick={() => onPedirConfirmacion({ tipo: 'deshacer-salida', horario })}
          >
            Deshacer salida
          </Button>
        </span>
      )}
    </div>
  );
}

function FilaSeguimiento({
  horario,
  onPedirConfirmacion,
}: {
  horario: HorarioHoy;
  onPedirConfirmacion: (accion: AccionPendiente) => void;
}) {
  return (
    <tr>
      <td className="py-2.5 px-4 font-semibold tabular-nums">{horario.hora_llegada}</td>
      <td className="py-2.5 px-2">{horario.anden_puerta ?? '—'}</td>
      <td className="py-2.5 px-2 text-brand-900/60">{horario.codigo_proveedor ?? '—'}</td>
      <td className="py-2.5 px-2">
        {horario.nombre_proveedor}
        {horario.fuera_planificacion && (
          <span className="ml-2">
            <EtiquetaFueraPlanificacion />
          </span>
        )}
        {horario.bodegas && horario.bodegas.length > 0 && (
          <div className="mt-1">
            <ChipsBodegas bodegas={horario.bodegas} />
          </div>
        )}
      </td>
      <td className="py-2.5 px-2 text-brand-900/60">
        {CLASIFICACIONES.find((c) => c.valor === horario.clasificacion)?.etiqueta}
      </td>
      <td className="py-2.5 px-2">
        <BadgeEstadoHorario estado={horario.estado} />
      </td>
      <td className="py-2.5 px-2 tabular-nums">{horario.hora_arribo_real ?? '—'}</td>
      <td className="py-2.5 px-2 text-brand-900/60 font-mono text-xs">{horario.nro_documento_bc ?? '—'}</td>
      <td className="py-2.5 px-4 text-right whitespace-nowrap">
        <BotonesAccion horario={horario} onPedirConfirmacion={onPedirConfirmacion} compacto />
      </td>
    </tr>
  );
}

function TarjetaSeguimiento({
  horario,
  onPedirConfirmacion,
}: {
  horario: HorarioHoy;
  onPedirConfirmacion: (accion: AccionPendiente) => void;
}) {
  return (
    <div className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-brand-900 leading-tight">{horario.nombre_proveedor}</p>
          {horario.codigo_proveedor && <p className="text-xs text-brand-900/50">{horario.codigo_proveedor}</p>}
          {horario.fuera_planificacion && (
            <p className="mt-1">
              <EtiquetaFueraPlanificacion />
            </p>
          )}
        </div>
        <BadgeEstadoHorario estado={horario.estado} />
      </div>

      <div className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <p className="text-[11px] uppercase text-brand-900/40">Llegada</p>
          <p className="font-semibold tabular-nums">{horario.hora_llegada}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase text-brand-900/40">Andén/Puerta</p>
          <p>{horario.anden_puerta ?? '—'}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase text-brand-900/40">Clasificación</p>
          <p>{CLASIFICACIONES.find((c) => c.valor === horario.clasificacion)?.etiqueta}</p>
        </div>
      </div>

      {horario.bodegas && horario.bodegas.length > 0 && (
        <p className="text-xs text-brand-900/50 flex items-center gap-1.5">
          Bodega: <ChipsBodegas bodegas={horario.bodegas} />
        </p>
      )}

      {horario.nro_documento_bc && (
        <p className="text-xs text-brand-900/50">
          Documento BC: <span className="font-mono">{horario.nro_documento_bc}</span>
        </p>
      )}

      {horario.hora_arribo_real && (
        <p className="text-xs text-brand-900/50">
          Llegó a las <span className="font-semibold tabular-nums text-brand-900">{horario.hora_arribo_real}</span>
        </p>
      )}

      <BotonesAccion horario={horario} onPedirConfirmacion={onPedirConfirmacion} compacto={false} />
    </div>
  );
}

/**
 * Resultado del buscador (04-dic-2026, pedido del usuario): al llegar un
 * proveedor, el Guardia lo busca y ve TODOS sus ingresos de hoy juntos,
 * de todas las clasificaciones y bodegas, incluidos los ya recibidos. Así,
 * si entrega el mismo día en dos almacenes, no se le pasa ninguno.
 */
function GrupoProveedorBusqueda({
  ingresos,
  onPedirConfirmacion,
}: {
  ingresos: HorarioHoy[];
  onPedirConfirmacion: (accion: AccionPendiente) => void;
}) {
  const primero = ingresos[0];
  const bodegas = Array.from(new Set(ingresos.flatMap((i) => i.bodegas ?? []))).sort();

  return (
    <Card className="p-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-brand-900/10 bg-brand-900/3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-brand-900 leading-tight">{primero.nombre_proveedor}</p>
          {primero.codigo_proveedor && <p className="text-xs text-brand-900/50">{primero.codigo_proveedor}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-brand-900/60">
          <span className="font-semibold">
            {ingresos.length} {ingresos.length === 1 ? 'ingreso' : 'ingresos'} hoy
          </span>
          <ChipsBodegas bodegas={bodegas} />
        </div>
      </div>
      <div className="divide-y divide-brand-900/6">
        {ingresos.map((h) => (
          <div key={h.id_horario_entrega_proveedor} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              <div>
                <p className="text-[11px] uppercase text-brand-900/40">Llegada</p>
                <p className="font-semibold tabular-nums">{h.hora_llegada}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-brand-900/40">Clasificación</p>
                <p>{CLASIFICACIONES.find((c) => c.valor === h.clasificacion)?.etiqueta}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-brand-900/40">Andén/Puerta</p>
                <p>{h.anden_puerta ?? '—'}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-brand-900/40">Bodega</p>
                <div>{h.bodegas && h.bodegas.length > 0 ? <ChipsBodegas bodegas={h.bodegas} /> : '—'}</div>
              </div>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="flex items-center gap-2">
                <BadgeEstadoHorario estado={h.estado} />
                {h.fuera_planificacion && <EtiquetaFueraPlanificacion />}
              </span>
              <BotonesAccion horario={h} onPedirConfirmacion={onPedirConfirmacion} compacto />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function useRelojEnVivo() {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(intervalo);
  }, []);
  return ahora;
}

const TEXTOS_ACCION: Record<TipoAccion, { titulo: string; pregunta: string; boton: string }> = {
  salida: {
    titulo: 'Confirmar salida del proveedor',
    pregunta:
      '¿Confirmas que este proveedor se fue AHORA? Si hoy tiene turnos seguidos, la salida queda en todos. Después deja de aparecer en la lista.',
    boton: 'Sí, marcar salida',
  },
  'deshacer-salida': {
    titulo: 'Deshacer la salida',
    pregunta:
      'Se borra la salida marcada y el proveedor vuelve a la lista. Cuando se vaya de verdad, márcala otra vez.',
    boton: 'Sí, deshacer',
  },
  arribo: {
    titulo: 'Confirmar arribo del proveedor',
    pregunta: '¿Confirmas que este proveedor llegó AHORA a recepción?',
    boton: 'Sí, marcar arribo',
  },
  'solicitar-aprobacion': {
    titulo: 'Solicitar aprobación de arribo tardío',
    pregunta:
      'Este horario ya pasó a Rechazado. Se enviará una solicitud a Calidad por correo; el proveedor solo pasará a Arribo si la aprueban.',
    boton: 'Sí, enviar solicitud',
  },
};

function ModalConfirmacion({
  accion,
  onCancelar,
  onConfirmar,
  cargando,
  error,
}: {
  accion: AccionPendiente;
  onCancelar: () => void;
  onConfirmar: () => void;
  cargando: boolean;
  error: string | null;
}) {
  const ahora = useRelojEnVivo();
  const { horario, tipo } = accion;
  const textos = TEXTOS_ACCION[tipo];

  return (
    <Modal onClose={onCancelar} title={textos.titulo} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-brand-900/70">{textos.pregunta}</p>

        <div className="rounded-md border border-brand-900/10 divide-y divide-brand-900/6 text-sm">
          <div className="flex justify-between px-3 py-2">
            <span className="text-brand-900/50">Proveedor</span>
            <span className="font-medium text-brand-900">{horario.nombre_proveedor}</span>
          </div>
          {horario.codigo_proveedor && (
            <div className="flex justify-between px-3 py-2">
              <span className="text-brand-900/50">Código BC</span>
              <span className="font-medium text-brand-900">{horario.codigo_proveedor}</span>
            </div>
          )}
          <div className="flex justify-between px-3 py-2">
            <span className="text-brand-900/50">Clasificación</span>
            <span className="font-medium text-brand-900">
              {CLASIFICACIONES.find((c) => c.valor === horario.clasificacion)?.etiqueta}
            </span>
          </div>
          <div className="flex justify-between px-3 py-2">
            <span className="text-brand-900/50">Andén/Puerta</span>
            <span className="font-medium text-brand-900">{horario.anden_puerta ?? '—'}</span>
          </div>
          <div className="flex justify-between px-3 py-2">
            <span className="text-brand-900/50">Hora programada</span>
            <span className="font-medium text-brand-900">{horario.hora_llegada}</span>
          </div>
          {(tipo === 'salida' || tipo === 'deshacer-salida') && horario.hora_arribo_real && (
            <div className="flex justify-between px-3 py-2">
              <span className="text-brand-900/50">Llegó a las</span>
              <span className="font-medium text-brand-900 tabular-nums">{horario.hora_arribo_real}</span>
            </div>
          )}
          {tipo === 'deshacer-salida' ? (
            <div className="flex justify-between px-3 py-2 bg-brand-900/4">
              <span className="text-brand-900/50">Salida que se borra</span>
              <span className="font-semibold text-brand-900 tabular-nums">{horario.hora_salida_real}</span>
            </div>
          ) : (
            <div className="flex justify-between px-3 py-2 bg-brand-900/4">
              <span className="text-brand-900/50">
                {tipo === 'arribo'
                  ? 'Hora de arribo a registrar'
                  : tipo === 'salida'
                    ? 'Hora de salida a registrar'
                    : 'Hora de la solicitud'}
              </span>
              <span className="font-semibold text-brand-900 tabular-nums">
                {ahora.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            </div>
          )}
        </div>

        {error && <p className="text-xs text-brand-wine">{error}</p>}

        <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
          <Button
            variant="ghost"
            className="text-sm px-4 min-h-11 w-full sm:w-auto order-2 sm:order-1"
            onClick={onCancelar}
            disabled={cargando}
          >
            Cancelar
          </Button>
          <Button
            className="text-sm px-4 min-h-11 w-full sm:w-auto order-1 sm:order-2"
            isLoading={cargando}
            onClick={onConfirmar}
          >
            {textos.boton}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SeguimientoContenido() {
  const [tab, setTab] = useState<ClasificacionHorario | 'Todas'>('Todas');
  const [busqueda, setBusqueda] = useState('');
  const [accionPendiente, setAccionPendiente] = useState<AccionPendiente | null>(null);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const textoBuscado = normalizarTexto(busqueda);
  const buscando = textoBuscado.length >= MINIMO_BUSQUEDA;

  const { data: horarios, isLoading } = useQuery({
    queryKey: ['horarios-entrega-hoy', tab],
    queryFn: () => horariosEntregaApi.listarHoy(tab === 'Todas' ? undefined : tab),
    refetchInterval: INTERVALO_REFRESCO_MS,
    enabled: !buscando,
  });

  // Al buscar: todas las clasificaciones y también los ya recibidos, para
  // que el Guardia vea el día completo del proveedor.
  const { data: delDia, isLoading: cargandoBusqueda } = useQuery({
    queryKey: ['horarios-entrega-hoy', 'busqueda'],
    queryFn: () => horariosEntregaApi.listarHoy(undefined, true),
    refetchInterval: INTERVALO_REFRESCO_MS,
    enabled: buscando,
  });

  const gruposBusqueda = useMemo(() => {
    if (!buscando) return [];
    const grupos = new Map<number, HorarioHoy[]>();
    for (const h of (delDia ?? []).filter(conPedidoHoy)) {
      const coincide =
        normalizarTexto(h.nombre_proveedor).includes(textoBuscado) ||
        normalizarTexto(h.codigo_proveedor).includes(textoBuscado);
      if (!coincide) continue;
      grupos.set(h.id_proveedor, [...(grupos.get(h.id_proveedor) ?? []), h]);
    }
    return Array.from(grupos.values())
      .map((ingresos) => [...ingresos].sort((a, b) => a.hora_llegada.localeCompare(b.hora_llegada)))
      .sort((a, b) => (a[0].nombre_proveedor ?? '').localeCompare(b[0].nombre_proveedor ?? ''));
  }, [buscando, delDia, textoBuscado]);

  const visibles = useMemo(() => (horarios ?? []).filter(conPedidoHoy), [horarios]);

  const pedirConfirmacion = (accion: AccionPendiente) => {
    setErrorModal(null);
    setAccionPendiente(accion);
  };

  function cerrarModal() {
    setAccionPendiente(null);
    setErrorModal(null);
  }

  const confirmar = useMutation<unknown, unknown, AccionPendiente>({
    mutationFn: (accion: AccionPendiente) => {
      const id = accion.horario.id_horario_entrega_proveedor;
      switch (accion.tipo) {
        case 'arribo':
          return horariosEntregaApi.marcarArribo(id);
        case 'salida':
          return horariosEntregaApi.marcarSalida(id);
        case 'deshacer-salida':
          return horariosEntregaApi.deshacerSalida(id);
        default:
          return horariosEntregaApi.solicitarAprobacion(id);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['horarios-entrega-hoy'] });
      cerrarModal();
    },
    onError: (e: unknown) => {
      const mensaje = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErrorModal(mensaje ?? 'No se pudo registrar. Intenta de nuevo.');
    },
  });

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-brand-900 flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-brand-700">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          Seguimiento de entregas de hoy
        </h1>
        <p className="text-brand-900/50 text-xs mt-0.5">
          Se actualiza solo cada {INTERVALO_REFRESCO_MS / 1000}s. Cada proveedor deja de aparecer aquí cuando se marca su salida.
        </p>
      </div>

      <BarraBusqueda
        valor={busqueda}
        onCambiar={setBusqueda}
        placeholder="Buscar proveedor por nombre o código…"
        className="max-w-none sm:max-w-md min-h-11"
      />

      {buscando ? (
        cargandoBusqueda ? (
          <div className="flex justify-center py-12">
            <Spinner className="h-6 w-6" />
          </div>
        ) : gruposBusqueda.length === 0 ? (
          <Card>
            <p className="text-sm text-brand-900/60 text-center py-10">Ningún proveedor con ingresos hoy coincide con la búsqueda.</p>
          </Card>
        ) : (
          <div className="space-y-3">
            {gruposBusqueda.map((ingresos) => (
              <GrupoProveedorBusqueda key={ingresos[0].id_proveedor} ingresos={ingresos} onPedirConfirmacion={pedirConfirmacion} />
            ))}
          </div>
        )
      ) : (
      <>
      <div className="sm:hidden">
        <select
          value={tab}
          onChange={(e) => setTab(e.target.value as ClasificacionHorario | 'Todas')}
          className="w-full border border-brand-900/15 rounded-md px-3 py-2.5 text-sm bg-white text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-700/30"
        >
          <option value="Todas">Todas</option>
          {CLASIFICACIONES.map((c) => (
            <option key={c.valor} value={c.valor}>
              {c.etiqueta}
            </option>
          ))}
        </select>
      </div>

      <div className="hidden sm:flex items-center gap-1 border-b border-brand-900/10 overflow-x-auto">
        {(['Todas', ...CLASIFICACIONES.map((c) => c.valor)] as const).map((valor) => (
          <button
            key={valor}
            onClick={() => setTab(valor)}
            className={`shrink-0 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === valor ? 'border-brand-700 text-brand-900' : 'border-transparent text-brand-900/40 hover:text-brand-900/70'
            }`}
          >
            {valor === 'Todas' ? 'Todas' : CLASIFICACIONES.find((c) => c.valor === valor)?.etiqueta}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : visibles.length === 0 ? (
        <Card>
          <p className="text-sm text-brand-900/60 text-center py-10">
            No hay entregas pendientes para hoy (o todos los que llegaron ya salieron).
          </p>
        </Card>
      ) : (
        <>
          <Card className="p-0 overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-brand-900/50 border-b border-brand-900/10">
                    <th className="py-2 px-4">Llegada</th>
                    <th className="py-2 px-2">Andén/Puerta</th>
                    <th className="py-2 px-2">Código</th>
                    <th className="py-2 px-2">Proveedor</th>
                    <th className="py-2 px-2">Clasificación</th>
                    <th className="py-2 px-2">Estado</th>
                    <th className="py-2 px-2">Llegó</th>
                    <th className="py-2 px-2">Documento BC</th>
                    <th className="py-2 px-4"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-900/6">
                  {visibles.map((h) => (
                    <FilaSeguimiento key={h.id_horario_entrega_proveedor} horario={h} onPedirConfirmacion={pedirConfirmacion} />
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="md:hidden space-y-3">
            {visibles.map((h) => (
              <Card key={h.id_horario_entrega_proveedor} className="p-0">
                <TarjetaSeguimiento horario={h} onPedirConfirmacion={pedirConfirmacion} />
              </Card>
            ))}
          </div>
        </>
      )}
      </>
      )}

      {accionPendiente && (
        <ModalConfirmacion
          accion={accionPendiente}
          onCancelar={cerrarModal}
          onConfirmar={() => confirmar.mutate(accionPendiente)}
          cargando={confirmar.isPending}
          error={errorModal}
        />
      )}
    </div>
  );
}

/**
 * Pantalla del Guardia, Sistemas y Calidad (Calidad desde el 23-oct-2026;
 * antes solo Guardia y Sistemas). Admin y Compras no entran. El backend ya
 * le dejaba a Calidad leer el día y marcar arribos
 * (HorarioEntregaService::verificarAccesoOperativo / CambiarEstado).
 */
export default function SeguimientoHoyPage() {
  const { esSistemas, esGuardia, esCalidad } = useAuth();

  return (
    <RoleRoute allow={esSistemas || esGuardia || esCalidad}>
      <SeguimientoContenido />
    </RoleRoute>
  );
}
