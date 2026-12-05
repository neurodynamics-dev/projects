/* Datas no formato brasileiro, a partir de textos ISO locais
   ("2026-12-04" ou "2026-12-04T09:14"). Sem fuso: tudo é horário de
   Brasília, e nada aqui depende do fuso do navegador. */

function partes(iso: string) {
  const [d, h] = iso.split('T');
  const [a, m, dia] = (d ?? '').split('-');
  return { a: a ?? '', m: m ?? '', dia: dia ?? '', h: (h ?? '').slice(0, 5) };
}

export function data(iso?: string | null): string {
  if (!iso) return '';
  const p = partes(iso);
  return `${p.dia}/${p.m}/${p.a}`;
}

export function dataHora(iso?: string | null): string {
  if (!iso) return '';
  const p = partes(iso);
  return p.h ? `${p.dia}/${p.m}/${p.a}, ${p.h}` : data(iso);
}

export function hora(iso: string): string {
  return partes(iso).h;
}

function diaUTC(iso: string): number {
  const p = partes(iso);
  return Date.UTC(Number(p.a), Number(p.m) - 1, Number(p.dia));
}

/** Dias de a até b (positivo se b vem depois). */
export function diasEntre(a: string, b: string): number {
  return Math.round((diaUTC(b) - diaUTC(a)) / 86_400_000);
}

/** "hoje, 09:14", "ontem, 16:40", "há 3 dias" ou a data. */
export function quando(iso: string, hoje: string): string {
  const d = diasEntre(iso, hoje);
  const h = hora(iso);
  if (d === 0) return h ? `hoje, ${h}` : 'hoje';
  if (d === 1) return h ? `ontem, ${h}` : 'ontem';
  if (d > 1 && d < 7) return `há ${d} dias`;
  return data(iso);
}

/** "vence em 9 dias", "vence amanhã", "venceu há 2 dias". */
export function prazo(iso: string, hoje: string, verbo = 'vence'): string {
  const d = diasEntre(hoje, iso);
  if (d === 0) return `${verbo} hoje`;
  if (d === 1) return `${verbo} amanhã`;
  if (d > 1) return `${verbo} em ${d} dias`;
  const passado = verbo === 'vence' ? 'venceu' : verbo;
  return d === -1 ? `${passado} ontem` : `${passado} há ${-d} dias`;
}

/** Saudação pela hora do dia. */
export function saudacao(iso: string): string {
  const h = Number(hora(iso).slice(0, 2));
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Número no formato brasileiro: 1.284 e 0,94. */
export function numero(n: number, casas = 0): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "Sexta-feira, 4 de dezembro de 2026". */
export function porExtenso(iso: string): string {
  const p = partes(iso);
  const dia = new Date(Date.UTC(Number(p.a), Number(p.m) - 1, Number(p.dia))).getUTCDay();
  const nome = DIAS[dia] ?? '';
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${Number(p.dia)} de ${MESES[Number(p.m) - 1]} de ${p.a}`;
}
