/* A mesma biblioteca, para quem importa (Vite, Node). O código mora em
   nro-sso.js, que roda como script clássico e deixa NROSSO no global. */
import './nro-sso.js';

const NROSSO = globalThis.NROSSO;
export default NROSSO;
export const { VERSAO, PADRAO, iniciar, cliente, ligar, armazem, opcoesDeAuth, destino, enderecoDaEntrada, irParaEntrada, lerToken } = NROSSO;
