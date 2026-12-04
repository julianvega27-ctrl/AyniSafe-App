import { useCallback, useEffect, useState } from 'react';
import { api, type ContenidoPublico } from '../api/cliente';
import { Estructura, useTitulo } from '../componentes/Estructura';
import { FalloDeConexion } from '../componentes/FalloDeConexion';
import { Icono } from '../componentes/iconos';

const DOCUMENTOS = {
  privacidad: 'Política de privacidad',
  terminos: 'Términos y condiciones',
} as const;

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly contenido: ContenidoPublico }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

/** Paginas `/privacidad` y `/terminos`: su texto sale del contenido publico versionado. */
export function Legal({ documento }: { readonly documento: keyof typeof DOCUMENTOS }) {
  const titulo = DOCUMENTOS[documento];
  useTitulo(titulo);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const reintentar = useCallback(() => {
    setCarga({ estado: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  useEffect(() => {
    const control = new AbortController();
    api
      .contenidoPublico(control.signal)
      .then((r) => setCarga(r.tipo === 'ok' ? { estado: 'listo', contenido: r.datos } : { estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' }))
      .catch(() => {
        /* cancelada al salir de la pagina */
      });
    return () => control.abort();
  }, [intento]);

  const doc = carga.estado === 'listo' ? carga.contenido[documento] : undefined;
  const secciones = doc?.estado === 'aprobado' ? (doc.secciones ?? []) : [];
  const fecha = carga.estado === 'listo' ? carga.contenido.actualizadoAt : undefined;

  return (
    <Estructura completa>
      <article className="sitio-legal">
        <h1>{titulo}</h1>
        {carga.estado === 'cargando' ? (
          <p role="status" className="pendiente">
            <Icono nombre="reloj" />
            <span>Cargando información…</span>
          </p>
        ) : null}
        {carga.estado === 'fallo' ? <FalloDeConexion tipo={carga.causa} onReintentar={reintentar} /> : null}
        {carga.estado === 'listo' && secciones.length === 0 ? (
          <p className="pendiente">
            <Icono nombre="reloj" />
            <span>Aún no disponible</span>
          </p>
        ) : null}
        {secciones.length > 0 ? (
          <>
            {fecha ? <p className="sitio-legal__fecha">Actualizado el {fecha.split('-').reverse().join('/')}</p> : null}
            {secciones.map((s) => (
              <section key={s.titulo}>
                <h2>{s.titulo}</h2>
                <p>{s.texto}</p>
              </section>
            ))}
          </>
        ) : null}
      </article>
    </Estructura>
  );
}
