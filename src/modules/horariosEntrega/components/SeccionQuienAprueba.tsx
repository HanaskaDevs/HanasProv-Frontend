import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as horariosEntregaApi from '../api/horariosEntregaApi';
import type { ClasificacionHorario, ConfiguracionAprobadores } from '../types';
import Card from '../../../shared/components/Card';
import Button from '../../../shared/components/Button';
import Badge from '../../../shared/components/Badge';
import Spinner from '../../../shared/components/Spinner';
import { CLAVE_DELEGACIONES, ETIQUETA_CLASIFICACION, ORDEN_CLASIFICACIONES, mensajeDeError } from '../utils/aprobaciones';

const CLASE_CAMPO =
  'w-full rounded-md border border-brand-900/15 px-3 py-2 text-sm text-brand-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand-700/30';

function AvisoCuenta({ tieneCuenta, nombre }: { tieneCuenta: boolean; nombre: string | null }) {
  return tieneCuenta ? (
    <span className="text-xs text-emerald-700">{nombre}</span>
  ) : (
    <span className="text-xs text-amber-700">Sin cuenta activa en el portal: no podrá aprobar.</span>
  );
}

/**
 * "Quién aprueba" (solo Sistemas, 18-dic-2026): el correo del aprobador de
 * cada clasificación y la lista de supervisores a quienes se puede delegar.
 * Se guarda en Configuraciones y manda sobre config/portal.php, así que
 * sumar un supervisor no necesita desplegar nada. Cada correo muestra si
 * tiene cuenta activa en la empresa: sin cuenta no podría entrar a aprobar.
 */
function aprobadoresDe(config: ConfiguracionAprobadores): Record<ClasificacionHorario, string> {
  const mapa = { Perecibles: '', No_Perecibles: '', Fruver: '' } as Record<ClasificacionHorario, string>;
  config.aprobadores.forEach((a) => {
    mapa[a.clasificacion] = a.correo;
  });
  return mapa;
}

export default function SeccionQuienAprueba() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['arribo-configuracion-aprobadores'],
    queryFn: horariosEntregaApi.obtenerConfiguracionAprobadores,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Spinner className="h-5 w-5" />
      </div>
    );
  }
  if (isError || !data) return null;

  return <FormularioQuienAprueba data={data} />;
}

function FormularioQuienAprueba({ data }: { data: ConfiguracionAprobadores }) {
  const queryClient = useQueryClient();
  const [aprobadores, setAprobadores] = useState(() => aprobadoresDe(data));
  const [supervisores, setSupervisores] = useState<string[]>(() => data.supervisores.map((s) => s.correo));
  const [nuevoSupervisor, setNuevoSupervisor] = useState('');
  const [guardado, setGuardado] = useState(false);

  const cargar = (config: ConfiguracionAprobadores) => {
    setAprobadores(aprobadoresDe(config));
    setSupervisores(config.supervisores.map((s) => s.correo));
  };

  const guardar = useMutation({
    mutationFn: () => horariosEntregaApi.guardarConfiguracionAprobadores({ aprobadores, supervisores }),
    onSuccess: (config) => {
      queryClient.setQueryData(['arribo-configuracion-aprobadores'], config);
      cargar(config);
      queryClient.invalidateQueries({ queryKey: CLAVE_DELEGACIONES });
      queryClient.invalidateQueries({ queryKey: ['horarios-entrega-aprobaciones'] });
      setGuardado(true);
    },
  });

  const estadoDe = (correo: string) => {
    const c = correo.trim().toLowerCase();
    return [...data.aprobadores, ...data.supervisores].find((p) => p.correo === c);
  };

  const agregar = () => {
    const correo = nuevoSupervisor.trim().toLowerCase();
    if (!correo || supervisores.includes(correo)) {
      setNuevoSupervisor('');
      return;
    }
    setSupervisores([...supervisores, correo]);
    setNuevoSupervisor('');
    setGuardado(false);
  };

  return (
    <Card className="p-4 space-y-4">
      <div>
        <h2 className="font-semibold text-brand-900">Quién aprueba</h2>
        <p className="text-xs text-brand-900/60 mt-0.5">
          La solicitud le llega a quien aprueba la clasificación del turno. Si el camión trae varias, les llega a todos
          y vale la primera respuesta. Los supervisores son a quienes se pueden delegar las aprobaciones.
        </p>
      </div>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setGuardado(false);
          guardar.mutate();
        }}
      >
        <div className="grid gap-3">
          {ORDEN_CLASIFICACIONES.map((clasificacion) => {
            const estado = estadoDe(aprobadores[clasificacion]);
            return (
              <label key={clasificacion} className="flex flex-col gap-1">
                <span className="text-sm font-medium text-brand-900">{ETIQUETA_CLASIFICACION[clasificacion]}</span>
                <input
                  type="email"
                  required
                  className={CLASE_CAMPO}
                  value={aprobadores[clasificacion]}
                  onChange={(e) => {
                    setAprobadores({ ...aprobadores, [clasificacion]: e.target.value });
                    setGuardado(false);
                  }}
                />
                {estado && <AvisoCuenta tieneCuenta={estado.tiene_cuenta} nombre={estado.nombre} />}
              </label>
            );
          })}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-brand-900">Supervisores</p>
          {supervisores.length === 0 ? (
            <p className="text-sm text-brand-900/50">Todavía no hay supervisores.</p>
          ) : (
            <ul className="divide-y divide-brand-900/10 rounded-md border border-brand-900/10">
              {supervisores.map((correo) => {
                const estado = estadoDe(correo);
                return (
                  <li key={correo} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <div className="flex-1 min-w-[12rem]">
                      <p className="text-sm text-brand-900 break-all">{correo}</p>
                      {estado ? (
                        <AvisoCuenta tieneCuenta={estado.tiene_cuenta} nombre={estado.nombre} />
                      ) : (
                        <Badge tone="info">Sin guardar</Badge>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11 sm:min-h-0"
                      onClick={() => {
                        setSupervisores(supervisores.filter((s) => s !== correo));
                        setGuardado(false);
                      }}
                    >
                      Quitar
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              className={CLASE_CAMPO}
              placeholder="correo@hanaska.com"
              value={nuevoSupervisor}
              onChange={(e) => setNuevoSupervisor(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  agregar();
                }
              }}
            />
            <Button type="button" variant="secondary" className="min-h-11 w-full sm:w-auto" onClick={agregar}>
              Agregar
            </Button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <Button type="submit" className="min-h-11 w-full sm:w-auto" isLoading={guardar.isPending}>
            Guardar
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 w-full sm:w-auto"
            disabled={guardar.isPending}
            onClick={() => {
              cargar(data);
              setGuardado(false);
            }}
          >
            Deshacer cambios
          </Button>
          {guardado && <span className="text-sm text-emerald-700">Guardado.</span>}
        </div>
        {guardar.isError && <p className="text-sm text-brand-wine">{mensajeDeError(guardar.error)}</p>}
      </form>
    </Card>
  );
}
