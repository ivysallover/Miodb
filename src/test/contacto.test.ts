import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOPES, mensajeLimpio, problemaMensaje } from '@/lib/contacto';

const bien = { nombre: ' Ana ', email: ' ana@correo.com ', mensaje: ' Hola ' };

describe('mensajes de contacto', () => {
  it('pide nombre, un mail posible y el mensaje', () => {
    expect(problemaMensaje(bien)).toBeNull();
    expect(problemaMensaje({ ...bien, nombre: ' ' })).toMatch(/nombre/);
    expect(problemaMensaje({ ...bien, email: 'ana@' })).toMatch(/mail/);
    expect(problemaMensaje({ ...bien, mensaje: '' })).toMatch(/mensaje/);
  });

  it('guarda solo sus campos, recortados al tope', () => {
    expect(mensajeLimpio({ ...bien, otra: 1 } as never)).toEqual({ nombre: 'Ana', email: 'ana@correo.com', empresa: '', mensaje: 'Hola' });
    expect(mensajeLimpio({ ...bien, mensaje: 'a'.repeat(9000) }).mensaje).toHaveLength(TOPES.mensaje);
  });

  it('las reglas de Firestore tienen los mismos topes', () => {
    const reglas = readFileSync('dashboard-ia/firestore.rules', 'utf8').split('match /mensajes_contacto/')[1].split('match /')[0];
    for (const [campo, tope] of Object.entries(TOPES)) expect(reglas).toContain(`request.resource.data.${campo}.size() <= ${tope}`);
  });
});
