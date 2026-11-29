import { useState, type ReactNode } from 'react';
import { api, type ContactoInformante, type ResumenIncidente } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Icono } from '../../componentes/iconos';
import { useSesion } from '../../sesion/SesionContexto';

type Estado =
  | { readonly estado: 'oculto' }
  | { readonly estado: 'cargando' }
  | { readonly estado: 'visible'; readonly contacto: ContactoInformante }
  | { readonly estado: 'restringido' }
  | { readonly estado: 'no-disponible' }
  | { readonly estado: 'fallo' };

const MODALIDAD = { invitado: 'reportó como invitado', cuenta: 'reportó con su cuenta' } as const;
const ENMASCARADO = '••• ••• •••';

/**
 * Solo el responsable de la principal de un incidente abierto y no vinculado puede consultarlo
 * (spec consultas/contacto-informante). La API decide; esto solo evita ofrecer el control a quien no
 * corresponde.
 */
export function puedeVerContacto(r: ResumenIncidente): boolean {
  return r.papel === 'principal' && r.responsable.esUsted && r.estado !== 'CERRADO' && !r.vinculado;
}

/**
 * Fila «Teléfono del informante» de los datos principales del incidente (consolidacion-telefono-contacto).
 * El número aparece enmascarado; «Mostrar» lo consulta a la API, que audita la entrega, y «Ocultar» lo
 * descarta. Vive solo en el estado de este componente: no se guarda en el navegador ni en la URL.
 */
export function FilaTelefonoInformante({ resumen }: { readonly resumen: ResumenIncidente }) {
  const { expirar } = useSesion();
  const [e, setE] = useState<Estado>({ estado: 'oculto' });
  if (!puedeVerContacto(resumen)) return null;

  const visible = e.estado === 'visible';

  const alternar = async () => {
    if (visible) {
      setE({ estado: 'oculto' });
      return;
    }
    setE({ estado: 'cargando' });
    const r = await api.contactoInformante(resumen.id);
    if (r.tipo === 'ok') return setE({ estado: 'visible', contacto: r.datos });
    if (r.tipo === 'error' && r.estado === 401) {
      expirar();
      return undefined;
    }
    if (r.tipo === 'error' && r.estado === 403) return setE({ estado: 'restringido' });
    if (r.tipo === 'error' && r.estado === 404) return setE({ estado: 'no-disponible' });
    return setE({ estado: 'fallo' });
  };

  let detalle: ReactNode;
  if (e.estado === 'visible' && e.contacto.telefono) {
    detalle = (
      <>
        <strong>{e.contacto.telefono}</strong>
        <span className="metadatos">{`${MODALIDAD[e.contacto.modalidad]} · consulta registrada`}</span>
      </>
    );
  } else if (e.estado === 'visible') {
    detalle = <span>{`Sin teléfono: ${MODALIDAD[e.contacto.modalidad]} y no autorizó compartirlo.`}</span>;
  } else if (e.estado === 'restringido') {
    detalle = <span><Icono nombre="aviso" /> Ya no eres el responsable de la principal o el caso cambió.</span>;
  } else if (e.estado === 'no-disponible') {
    detalle = <span><Icono nombre="aviso" /> Incidente no disponible.</span>;
  } else if (e.estado === 'fallo') {
    detalle = <span><Icono nombre="error" /> No pudimos consultar el teléfono. Inténtalo de nuevo.</span>;
  } else {
    detalle = (
      <>
        <span aria-hidden="true">{ENMASCARADO}</span>
        <span className="solo-lectores">Teléfono oculto</span>
      </>
    );
  }

  return (
    <>
      <dt>Teléfono del informante</dt>
      <dd>
        <div className="kv-accion">
          {/* Solo el icono: el nombre accesible y el title dicen la accion (texto + icono para lectores). */}
          <Boton
            variante="enlace"
            cargando={e.estado === 'cargando'}
            aria-pressed={visible}
            aria-label={visible ? 'Ocultar teléfono del informante' : 'Mostrar teléfono del informante'}
            title={visible ? 'Ocultar teléfono' : 'Mostrar teléfono'}
            onClick={() => void alternar()}
          >
            <Icono nombre={visible ? 'ojo-tachado' : 'ojo'} />
          </Boton>
          <span aria-live="polite">{detalle}</span>
        </div>
      </dd>
    </>
  );
}
