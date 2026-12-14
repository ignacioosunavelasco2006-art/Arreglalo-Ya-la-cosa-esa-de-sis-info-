import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit() {
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS public.notificaciones_whatsapp (
        id_whatsapp SERIAL PRIMARY KEY,
        id_usuario integer NOT NULL REFERENCES public.usuarios(id_usuario) ON DELETE CASCADE,
        telefono character varying(30) NOT NULL,
        tipo character varying(50) NOT NULL,
        mensaje text NOT NULL,
        enlace_wa text NOT NULL,
        estado character varying(20) NOT NULL DEFAULT 'enviado_simulado',
        fecha_envio timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
      );
    `);
  }

  formatearTelefonoBolivia(telefono: string): string {
    const limpio = (telefono ?? '').replace(/\D/g, '');
    if (!limpio) return '';
    return limpio.startsWith('591') ? limpio : `591${limpio}`;
  }

  generarEnlaceWa(telefono: string, texto: string): string {
    const numero = this.formatearTelefonoBolivia(telefono);
    return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  }

  async enviarNotificacion(
    usuario: { id_usuario: number; nombres?: string; telefono?: string },
    tipo: string,
    mensaje: string,
  ): Promise<void> {
    try {
      const numero = this.formatearTelefonoBolivia(usuario.telefono ?? '');
      if (!numero) {
        this.logger.warn(`Usuario ${usuario.id_usuario} sin teléfono para WhatsApp.`);
        return;
      }

      const textoCompleto = `*Arreglalo Ya* 🔔\nHola ${usuario.nombres ?? ''}, ${mensaje}`;
      const enlaceWa = this.generarEnlaceWa(numero, textoCompleto);

      await this.dataSource.query(
        `INSERT INTO notificaciones_whatsapp (id_usuario, telefono, tipo, mensaje, enlace_wa, estado)
         VALUES ($1, $2, $3, $4, $5, 'enviado_simulado')`,
        [usuario.id_usuario, `+${numero}`, tipo.slice(0, 50), textoCompleto, enlaceWa],
      );

      this.logger.log(`[WhatsApp Simulado -> +${numero}] ${mensaje}`);
    } catch (error) {
      this.logger.error(
        `Error simulando WhatsApp para usuario ${usuario.id_usuario}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async obtenerMios(idUsuario: number) {
    return this.dataSource.query(
      `SELECT id_whatsapp, telefono, tipo, mensaje, enlace_wa, estado, fecha_envio
         FROM notificaciones_whatsapp
        WHERE id_usuario = $1
        ORDER BY fecha_envio DESC
        LIMIT 20`,
      [idUsuario],
    );
  }
}