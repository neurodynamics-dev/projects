/* A porta de entrada dos arquivos: descobre o formato e lê. */

import { cronogramaDeCsv } from './csv';
import type { ExtrasPortaveis } from './extras';
import { lerJson } from './json';
import type { CronogramaPortavel } from './modelo';
import { lerMspdi } from './mspdi';

export type Formato = 'mspdi' | 'csv' | 'json';

export function formatoDe(nome: string, inicio: string): Formato {
  const ext = nome.toLowerCase().split('.').pop() ?? '';
  if (ext === 'mpp' || ext === 'mpt') {
    throw new Error('O .mpp é o formato fechado do MS Project. Abra o arquivo no MS Project (ou no ProjectLibre) e use '
      + 'Salvar como, XML (*.xml); depois importe o XML aqui.');
  }
  const t = inicio.replace(/^﻿/, '').trimStart();
  if (ext === 'xml' || t.startsWith('<?xml') || t.startsWith('<Project')) return 'mspdi';
  if (ext === 'json' || t.startsWith('{')) return 'json';
  return 'csv';
}

/** O cronograma do arquivo; do JSON do Projects, também o resto do plano (extras). */
export function lerArquivo(nome: string, texto: string, op: { horasDia?: number } = {}): { formato: Formato; cronograma: CronogramaPortavel; extras: ExtrasPortaveis | null } {
  const formato = formatoDe(nome, texto.slice(0, 200));
  if (formato === 'mspdi') return { formato, cronograma: lerMspdi(texto), extras: null };
  if (formato === 'json') {
    const j = lerJson(texto);
    return { formato, cronograma: j.cronograma, extras: j.extras };
  }
  return { formato, cronograma: cronogramaDeCsv(texto, op), extras: null };
}

export * from './extras';
export * from './modelo';
