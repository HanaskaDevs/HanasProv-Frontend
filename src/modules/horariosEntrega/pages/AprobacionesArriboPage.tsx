import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth';
import * as horariosEntregaApi from '../api/horariosEntregaApi';
import type { SolicitudAprobacionArribo } from '../types';
import Card from '../../../shared/components/Card';
import Button from '../../../shared/components/Button';
import Badge from '../../../shared/components/Badge';
import Spinner from '../../../shared/components/Spinner';
import Modal from '../../../shared/components/Modal';
import RoleRoute from '../../../routes/RoleRoute';
import SeccionDelegaciones from '../components/SeccionDelegaciones';
import SeccionQuienAprueba from '../components/SeccionQuienAprueba';
import { ETIQUETA_CLASIFICACION, mensajeDeError, soloHora } from '../utils/aprobaciones';

/**
 * Bandeja de aprobaciones de arribo tardío.
 *
 * Desde el 18-dic-2026 (pedido del usuario) la resuelve Bodega según la
 * clasificación del turno: Perecibles un jefe de operaciones, No perecibles
 * y Fruver otro. Si el camión trae varias clasificaciones, la solicitud les
 * llega a todos y vale la primera respuesta: a los demás se les muestra
 * "ya la aprobó X". Cada aprobador puede delegar sus días a un supervisor.
 * Sistemas entra de respaldo y es quien define quién aprueba.
 *
 * La regla de quién ve qué la aplica el backend (AprobadoresArriboService):
 * esta pantalla solo muestra lo que el servidor devuelve.
 */
const CLAVE_PENDIENTES = ['horarios-entrega-aprobaciones'];
const CLAVE_RESUELTAS = ['horarios-entrega-aprobaciones-resueltas'];

function Clasificaciones({ solicitud }: { solicitud: SolicitudAprobacionArribo }) {
  const lista = solicitud.clasificaciones ?? [];
  if (lista.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {lista.map((c) => (
        <Badge key={c} tone="info">
          {ETIQUETA_CLASIFICACION[c] ?? c}
        </Badge>
      ))}
    </div>
  );
}

function TarjetaSolicitud({
  solicitud,
  onAprobar,
  onRechazar,
  cargando,
}: {
  solicitud: SolicitudAprobacionArribo;
  onAprobar: () => void;
  onRechazar: () => void;
  cargando: boolean;
}) {
  const reemplazo = solicitud.en_reemplazo_de ?? [];
  const compartida = (solicitud.clasificaciones ?? []).length > 1;

  return (
    <Card className="p-0 overflow-hidden">
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-brand-900">{solicitud.nombre_proveedor ?? 'Proveedor'}</p>
            <p className="text-xs text-brand-900/50">Hora programada {solicitud.hora_llegada}</p>
          </div>
          <Clasificaciones solicitud={solicitud} />
        </div>

        {reemplazo.length > 0 && (
          <p className="text-xs rounded-md bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2">
            Hoy reemplazas a <strong>{reemplazo.join(' y ')}</strong>.
          </p>
        )}
        {compartida && (
          <p className="text-xs text-brand-900/60">
            Trae varias clasificaciones: también le llegó a quien aprueba las otras. Basta con que uno la apruebe.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <p className="text-[11px] uppercase text-brand-900/40">Solicitado por</p>
            <p>{solicitud.solicitado_por ?? '—'}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-brand-900/40">Fecha de solicitud</p>
            <p className="tabular-nums">{solicitud.fecha_solicitud}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <Button className="flex-1 min-h-11" onClick={onAprobar} isLoading={cargando}>
            Aprobar arribo
          </Button>
          <Button variant="secondary" className="flex-1 min-h-11" onClick={onRechazar} disabled={cargando}>
            Rechazar
          </Button>
        </div>
      </div>
    </Card>
  );
}

function FilaResuelta({ solicitud }: { solicitud: SolicitudAprobacionArribo }) {
  const aprobada = solicitud.estado === 'Aprobada';
  return (
    <li className="py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex-1 min-w-[14rem]">
        <p className="text-sm font-medium text-brand-900">{solicitud.nombre_proveedor ?? 'Proveedor'}</p>
        <p className="text-xs text-brand-900/60">
          {aprobada ? 'La aprobó' : 'La rechazó'} {solicitud.resuelto_por ?? 'alguien'}
          {solicitud.fecha_resolucion ? ` a las ${soloHora(solicitud.fecha_resolucion)}` : ''}
          {!aprobada && solicitud.comentario_resolucion ? ` · ${solicitud.comentario_resolucion}` : ''}
        </p>
      </div>
      <Clasificaciones solicitud={solicitud} />
      <Badge tone={aprobada ? 'success' : 'danger'}>{aprobada ? 'Aprobada' : 'Rechazada'}</Badge>
    </li>
  );
}

function ModalMotivoRechazo({
  onCancelar,
  onConfirmar,
  cargando,
  error,
}: {
  onCancelar: () => void;
  onConfirmar: (motivo: string) => void;
  cargando: boolean;
  error: string | null;
}) {
  const [motivo, setMotivo] = useState('');

  return (
    <Modal onClose={onCancelar} title="Rechazar solicitud de arribo" maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-brand-900/70">
          El horario queda en Rechazado en firme. Puedes explicar el motivo (opcional).
        </p>
        <textarea
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          rows={3}
          maxLength={250}
          className="w-full border border-brand-900/15 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30"
          placeholder="Motivo del rechazo (opcional)"
        />
        <p className="text-right text-xs text-brand-900/40 -mt-3">{motivo.length} / 250</p>
        {error && <p className="text-sm text-brand-wine">{error}</p>}
        <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
          <Button variant="ghost" className="min-h-11 w-full sm:w-auto" onClick={onCancelar} disabled={cargando}>
            Cancelar
          </Button>
          <Button className="min-h-11 w-full sm:w-auto" isLoading={cargando} onClick={() => onConfirmar(motivo)}>
            Confirmar rechazo
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function AprobacionesContenido({ esSistemas }: { esSistemas: boolean }) {
  const queryClient = useQueryClient();
  const [solicitudParaRechazar, setSolicitudParaRechazar] = useState<SolicitudAprobacionArribo | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const { data: solicitudes, isLoading } = useQuery({
    queryKey: CLAVE_PENDIENTES,
    queryFn: horariosEntregaApi.listarSolicitudesAprobacion,
    refetchInterval: 30_000,
  });

  const { data: resueltas } = useQuery({
    queryKey: CLAVE_RESUELTAS,
    queryFn: horariosEntregaApi.listarSolicitudesResueltas,
    refetchInterval: 30_000,
  });

  const refrescar = () => {
    queryClient.invalidateQueries({ queryKey: CLAVE_PENDIENTES });
    queryClient.invalidateQueries({ queryKey: CLAVE_RESUELTAS });
  };

  const aprobar = useMutation({
    mutationFn: (id: number) => horariosEntregaApi.aprobarSolicitud(id),
    onMutate: () => setAviso(null),
    onSuccess: refrescar,
    // "Ya la aprobó X": otro aprobador fue más rápido. Se avisa y se refresca.
    onError: (error) => {
      setAviso(mensajeDeError(error));
      refrescar();
    },
  });

  const rechazar = useMutation({
    mutationFn: ({ id, motivo }: { id: number; motivo?: string }) => horariosEntregaApi.rechazarSolicitud(id, motivo),
    onSuccess: () => {
      refrescar();
      setSolicitudParaRechazar(null);
    },
    onError: (error) => {
      // Si ya la resolvió otro, el modal no tiene sentido: se cierra y se avisa arriba.
      const estado = (error as { response?: { status?: number } })?.response?.status;
      if (estado === 422 && !mensajeDeError(error).toLowerCase().includes('motivo')) {
        setSolicitudParaRechazar(null);
        setAviso(mensajeDeError(error));
        refrescar();
      }
    },
  });

  const listaResueltas = resueltas ?? [];

  return (
    <div className="max-w-3xl mx-auto w-full space-y-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-brand-900">Solicitudes de aprobación de arribo</h1>
        <p className="text-brand-900/50 text-xs mt-0.5">
          Proveedores que llegaron después de la tolerancia y el Guardia pide igual registrar el arribo.
        </p>
      </div>

      {aviso && (
        <div className="rounded-md border border-brand-700/20 bg-brand-200/40 px-4 py-3 text-sm text-brand-900 flex items-start justify-between gap-3">
          <span>{aviso}</span>
          <button type="button" className="text-brand-900/50 hover:text-brand-900" onClick={() => setAviso(null)} aria-label="Cerrar aviso">
            ✕
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (solicitudes ?? []).length === 0 ? (
        <Card>
          <p className="text-sm text-brand-900/60 text-center py-10">No hay solicitudes pendientes.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {(solicitudes ?? []).map((s) => (
            <TarjetaSolicitud
              key={s.id_solicitud_aprobacion_arribo}
              solicitud={s}
              cargando={aprobar.isPending && aprobar.variables === s.id_solicitud_aprobacion_arribo}
              onAprobar={() => aprobar.mutate(s.id_solicitud_aprobacion_arribo)}
              onRechazar={() => {
                rechazar.reset();
                setSolicitudParaRechazar(s);
              }}
            />
          ))}
        </div>
      )}

      {listaResueltas.length > 0 && (
        <Card className="p-4">
          <h2 className="font-semibold text-brand-900">Resueltas hoy</h2>
          <ul className="divide-y divide-brand-900/10">
            {listaResueltas.map((s) => (
              <FilaResuelta key={s.id_solicitud_aprobacion_arribo} solicitud={s} />
            ))}
          </ul>
        </Card>
      )}

      <SeccionDelegaciones />

      {esSistemas && <SeccionQuienAprueba />}

      {solicitudParaRechazar && (
        <ModalMotivoRechazo
          cargando={rechazar.isPending}
          error={rechazar.isError ? mensajeDeError(rechazar.error) : null}
          onCancelar={() => setSolicitudParaRechazar(null)}
          onConfirmar={(motivo) =>
            rechazar.mutate({ id: solicitudParaRechazar.id_solicitud_aprobacion_arribo, motivo: motivo || undefined })
          }
        />
      )}
    </div>
  );
}

export default function AprobacionesArriboPage() {
  const { esSistemas, usuario } = useAuth();

  // Desde el 18-dic-2026 entran los aprobadores de Bodega y quien tenga hoy
  // una delegación (el backend lo calcula: resuelve_aprobaciones_arribo),
  // más Sistemas de respaldo. Calidad ya no. El backend es el que protege;
  // esto solo evita mostrar la pantalla vacía a quien no le toca.
  const resuelveArribos = usuario?.resuelve_aprobaciones_arribo ?? false;

  return (
    <RoleRoute allow={esSistemas || resuelveArribos}>
      <AprobacionesContenido esSistemas={esSistemas} />
    </RoleRoute>
  );
}
