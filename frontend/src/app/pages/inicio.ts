import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../core/auth.service';
import { ACCESOS_POR_ROL, NOMBRE_ROL } from '../core/menu';
import { ResumenInspector } from './inspector/resumen-inspector';

// Un emoji por cada acceso (se busca por la ruta a la que lleva)
const ICONO: Record<string, string> = {
  '/solicitudes/nueva': '📝',
  '/solicitudes': '📋',
  '/trabajos': '🛠️',
  '/reclamos': '📣',
  '/mi-perfil': '👤',
  '/oportunidades': '🔎',
  '/mis-ofertas': '💬',
  '/calendario': '📅',
  '/rendimiento': '📊',
  '/reclamos-trabajador': '📣',
  '/inspector/inspecciones': '🔍',
  '/supervisor/trabajadores': '✅',
  '/supervisor/reclamos': '📣',
  '/supervisor/devoluciones': '💸',
  '/supervisor/sanciones': '⚠️',
  '/supervisor/catalogos': '🗂️',
  '/supervisor/reportes': '📈',
  '/admin/parametros': '⚙️',
  '/admin/usuarios': '👥',
  '/admin/bitacora': '📜',
};

const DESCRIPCION_ROL: Record<string, string> = {
  cliente: 'Publica lo que necesitas y elige la mejor oferta.',
  trabajador: 'Encuentra trabajos en tus zonas y haz crecer tu reputación.',
  inspector: 'Verificas en terreno a los trabajadores para mantener la plataforma confiable.',
  supervisor: 'Revisas perfiles, reclamos y devoluciones para cuidar la calidad del servicio.',
  super_supervisor: 'Administras usuarios, parámetros y la bitácora del sistema.',
};

// Panel de inicio: bienvenida, resumen (inspector) y accesos de la función activa.
// Los accesos sin "ruta" aparecen como "Próximamente" hasta que construyamos esa pantalla.
@Component({
  selector: 'app-inicio',
  imports: [RouterLink, ResumenInspector],
  template: `
    <!-- Bienvenida -->
    <section class="hero mb-4">
      <span class="badge rounded-pill text-bg-light mb-2">{{ nombreRol() }}</span>
      <h1 class="display-6 fw-bold mb-1">{{ saludo() }}, {{ auth.usuario()?.nombres }} 👋</h1>
      <p class="lead mb-1">{{ descripcionRol() }}</p>
      <p class="small mb-0 opacity-75">{{ fechaHoy }}</p>
    </section>

    @if (auth.usuario()?.estado === 'suspendida') {
      <div class="alert alert-warning">
        <strong>Tu cuenta está suspendida.</strong>
        Mientras dure la suspensión no puedes ofertar, aceptar trabajos ni recibir solicitudes.
      </div>
    }

    <!-- Resumen propio del inspector -->
    @if (auth.rolActivo() === 'inspector') {
      <app-resumen-inspector />
    }

    <h2 class="h5 text-white mb-3">¿Qué quieres hacer hoy?</h2>
    <div class="row g-3">
      @for (acceso of accesos(); track acceso.texto) {
        <div class="col-12 col-sm-6 col-lg-4 col-xl-3">
          @if (acceso.ruta) {
            <a class="acceso card h-100 text-decoration-none" [routerLink]="acceso.ruta">
              <div class="card-body d-flex flex-column">
                <div class="icono mb-3" aria-hidden="true">{{ icono(acceso.ruta) }}</div>
                <h3 class="h6 mb-1">{{ acceso.texto }}</h3>
                <p class="small text-muted flex-grow-1 mb-3">{{ acceso.descripcion }}</p>
                <span class="small fw-semibold enlace">Abrir →</span>
              </div>
            </a>
          } @else {
            <div class="card h-100 opacity-50">
              <div class="card-body d-flex flex-column">
                <div class="icono mb-3" aria-hidden="true">🚧</div>
                <h3 class="h6 mb-1">{{ acceso.texto }}</h3>
                <p class="small text-muted flex-grow-1 mb-3">{{ acceso.descripcion }}</p>
                <span class="badge text-bg-secondary align-self-start">Próximamente</span>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .hero {
      position: relative;
      overflow: hidden;
      color: #fff;
      padding: 2rem;
      border-radius: 1.25rem;
      background: linear-gradient(135deg, #0d9488 0%, #0e7490 50%, #1e3a8a 100%);
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.3);
    }
    .hero::after {
      content: '';
      position: absolute;
      right: -70px;
      top: -70px;
      width: 240px;
      height: 240px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.12);
    }
    .acceso {
      color: var(--bs-body-color);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .acceso:hover {
      transform: translateY(-4px);
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.3);
    }
    .acceso .enlace {
      color: var(--brand-dark);
    }
    .icono {
      width: 3rem;
      height: 3rem;
      border-radius: 0.9rem;
      display: grid;
      place-items: center;
      font-size: 1.5rem;
      background: linear-gradient(135deg, #ccfbf1, #dbeafe);
    }
  `,
})
export class Inicio {
  protected auth = inject(AuthService);

  nombreRol = computed(() => NOMBRE_ROL[this.auth.rolActivo()] ?? this.auth.rolActivo());
  descripcionRol = computed(() => DESCRIPCION_ROL[this.auth.rolActivo()] ?? '');
  accesos = computed(() => ACCESOS_POR_ROL[this.auth.rolActivo()] ?? []);

  fechaHoy = this.fechaDeHoy();

  saludo() {
    const hora = new Date().getHours();
    return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  }

  icono(ruta: string) {
    return ICONO[ruta] ?? '✨';
  }

  private fechaDeHoy() {
    const texto = new Date().toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
}