import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as horariosEntregaApi from '../api/horariosEntregaApi';
import Card from '../../../shared/components/Card';
import Button from '../../../shared/components/Button';
import Badge from '../../../shared/components/Badge';
import Spinner from '../../../shared/components/Spinner';
import { CLAVE_DELEGACIONES, etiquetasClasificacion, fechaCorta, hoyLocal, mensajeDeError } from '../utils/aprobaciones';

const CLASE_CAMPO =
  'w-full rounded-md border border-brand-900/15 px-3 py-2 text-sm text-brand-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand-700/30';

/**
 * "Delegar mis aprobaciones" (18-dic-2026, pedido del usuario): quien
 * aprueba los arribos de una clasificación deja sus aprobaciones a un
 * supervisor (o al otro aprobador) por uno o varios días, por ejemplo su día
 * libre. Esos días los correos le llegan al delegado, con copia al titular,
 * y el delegado puede aprobar. El titular sigue pudiendo.
 *
 * Sistemas ve todas y puede delegar en nombre de un aprobador (por si se
 * enfermó y no puede entrar). El backend valida todo
 * (AprobadoresArriboService::crearDelegacion); esto es comodidad.
 */
export default function SeccionDelegaciones() {
  const queryClient = useQueryClient();
  const { data: panel, isLoading, isError } = useQuery({
    queryKey: CLAVE_DELEGACIONES,
    queryFn: horariosEntregaApi.obtenerDelegaciones,
    retry: false,
  });

  const hoy = hoyLocal();
  const [titularElegidoAMano, setIdTitular] = useState<number | ''>('');
  const [idDelegado, setIdDelegado] = useState<number | ''>('');
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [aviso, setAviso] = useState<string | null>(null);

  // El titular por defecto: uno mismo, o el primero con cuenta para Sistemas.
  const idTitular: number | '' =
    titularElegidoAMano !== '' ? titularElegidoAMano : (panel?.titulares.find((t) => t.id_usuario !== null)?.id_usuario ?? '');

  const titularElegido = panel?.titulares.find((t) => t.id_usuario === idTitular);

  // A quién se puede delegar: supervisores y aprobadores con cuenta, menos el titular.
  const candidatos = useMemo(
    () => (panel?.candidatos ?? []).filter((c) => c.tiene_cuenta && c.id_usuario !== null && c.id_usuario !== idTitular),
    [panel, idTitular]
  );

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: CLAVE_DELEGACIONES });
    queryClient.invalidateQueries({ queryKey: ['horarios-entrega-aprobaciones'] });
  };

  const crear = useMutation({
    mutationFn: () =>
      horariosEntregaApi.crearDelegacion({
        id_usuario_delegado: Number(idDelegado),
        desde,
        hasta,
        ...(panel?.es_sistemas && idTitular !== '' ? { id_usuario_titular: Number(idTitular) } : {}),
      }),
    onSuccess: () => {
      const nombre = candidatos.find((c) => c.id_usuario === idDelegado)?.nombre ?? 'esa persona';
      setAviso(
        desde === hasta
          ? `Listo: el ${fechaCorta(desde)} las aprobaciones le llegan a ${nombre}.`
          : `Listo: del ${fechaCorta(desde)} al ${fechaCorta(hasta)} las aprobaciones le llegan a ${nombre}.`
      );
      setIdDelegado('');
      invalidar();
    },
  });

  const anular = useMutation({
    mutationFn: (id: number) => horariosEntregaApi.anularDelegacion(id),
    onSuccess: invalidar,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Spinner className="h-5 w-5" />
      </div>
    );
  }

  // Sin aprobaciones a cargo ni delegaciones: la sección no aplica.
  if (isError || !panel) return null;

  return (
    <Card className="p-4 space-y-4">
      <div>
        <h2 className="font-semibold text-brand-900">
          {panel.puede_delegar && !panel.es_sistemas ? 'Delegar mis aprobaciones' : 'Delegaciones'}
        </h2>
        <p className="text-xs text-brand-900/60 mt-0.5">
          {panel.mis_clasificaciones.length > 0 && (
            <>
              Apruebas <strong>{etiquetasClasificacion(panel.mis_clasificaciones)}</strong>.{' '}
            </>
          )}
          Si vas a faltar, deja tus aprobaciones a un supervisor: esos días le llegan los correos a él (con copia a ti)
          y puede aprobar. Tú también sigues pudiendo.
        </p>
      </div>

      {panel.puede_delegar && (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setAviso(null);
            crear.mutate();
          }}
        >
          {panel.es_sistemas && (
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-sm font-medium text-brand-900">Aprobador que se ausenta</span>
              <select
                className={CLASE_CAMPO}
                value={idTitular}
                onChange={(e) => {
                  setIdTitular(e.target.value ? Number(e.target.value) : '');
                  setIdDelegado('');
                }}
              >
                {panel.titulares.map((t) => (
                  <option key={t.correo} value={t.id_usuario ?? ''} disabled={!t.tiene_cuenta}>
                    {(t.nombre ?? t.correo) + ' · ' + etiquetasClasificacion(t.clasificaciones)}
                    {t.tiene_cuenta ? '' : ' (sin cuenta en el portal)'}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-sm font-medium text-brand-900">
              {panel.es_sistemas ? 'Quién lo reemplaza' : 'Quién te reemplaza'}
            </span>
            <select
              className={CLASE_CAMPO}
              value={idDelegado}
              onChange={(e) => setIdDelegado(e.target.value ? Number(e.target.value) : '')}
              required
            >
              <option value="">Elegir…</option>
              {candidatos.map((c) => (
                <option key={c.correo} value={c.id_usuario ?? ''}>
                  {(c.nombre ?? c.correo) + (c.es_aprobador ? ' (aprobador)' : ' (supervisor)')}
                </option>
              ))}
            </select>
            {candidatos.length === 0 && (
              <span className="text-xs text-amber-700">
                Todavía no hay supervisores con cuenta en el portal. Sistemas los agrega en “Quién aprueba”.
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-brand-900">Desde</span>
            <input
              type="date"
              className={CLASE_CAMPO}
              min={hoy}
              value={desde}
              onChange={(e) => {
                setDesde(e.target.value);
                if (hasta < e.target.value) setHasta(e.target.value);
              }}
              required
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-brand-900">Hasta</span>
            <input
              type="date"
              className={CLASE_CAMPO}
              min={desde}
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              required
            />
          </label>

          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-2">
            <Button
              type="submit"
              className="min-h-11 w-full sm:w-auto"
              isLoading={crear.isPending}
              disabled={idDelegado === '' || (panel.es_sistemas && !titularElegido)}
            >
              Delegar
            </Button>
            <span className="text-xs text-brand-900/50">Hasta {panel.max_dias} días seguidos.</span>
          </div>

          {crear.isError && <p className="sm:col-span-2 text-sm text-brand-wine">{mensajeDeError(crear.error)}</p>}
          {aviso && <p className="sm:col-span-2 text-sm text-emerald-700">{aviso}</p>}
        </form>
      )}

      {panel.delegaciones.length > 0 ? (
        <ul className="divide-y divide-brand-900/10 border-t border-brand-900/10">
          {panel.delegaciones.map((d) => (
            <li key={d.id_delegacion} className="py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex-1 min-w-[14rem] text-sm">
                <p className="text-brand-900">
                  <strong>{d.delegado.nombre ?? d.delegado.correo}</strong> reemplaza a{' '}
                  <strong>{d.titular.nombre ?? d.titular.correo}</strong>
                </p>
                <p className="text-xs text-brand-900/60">
                  {d.desde === d.hasta ? `El ${fechaCorta(d.desde)}` : `Del ${fechaCorta(d.desde)} al ${fechaCorta(d.hasta)}`}
                  {d.clasificaciones.length > 0 && ` · ${etiquetasClasificacion(d.clasificaciones)}`}
                </p>
              </div>
              {d.vigente_hoy ? <Badge tone="success">Hoy</Badge> : <Badge tone="info">Próxima</Badge>}
              {d.puede_anular && (
                <Button
                  variant="ghost"
                  className="min-h-11 sm:min-h-0"
                  onClick={() => anular.mutate(d.id_delegacion)}
                  isLoading={anular.isPending && anular.variables === d.id_delegacion}
                >
                  Quitar
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-brand-900/50 border-t border-brand-900/10 pt-3">No hay delegaciones activas.</p>
      )}
      {anular.isError && <p className="text-sm text-brand-wine">{mensajeDeError(anular.error)}</p>}
    </Card>
  );
}
