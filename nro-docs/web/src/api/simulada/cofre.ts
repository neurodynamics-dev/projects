import type { ItemDetalhe, Pessoa, Revisao } from '../../dominio/tipos';
import { CLASSES, ESTADOS, NATUREZAS } from '../../dominio/estados';
import { compararLetras, departamentoDe } from '../../dominio/codigos';
import { BASE_DOCS, CINZA, Escritor, Pdf, dataCurta, notaDaClasse, rodape } from '../../exportacao/docnro';

/* O cofre simulado. No Docs de verdade, o arquivo de cada revisão é o
   que a equipe envia (o .docx do modelo NRO-PUB-002, exportado em PDF)
   e o motor guarda. Aqui ele é escrito na hora, no mesmo modelo: o
   cabeçalho com a logo, o departamento, o título e o código com a
   revisão; os títulos numerados; as tabelas do template; o histórico
   de revisões; e, na base, a nota da classe e o número da página.
   A base reserva os 46 mm da legenda de autenticação da cópia. */

export async function gerarPdfDoCofre(det: ItemDetalhe, letra: string, pessoas: Pessoa[]): Promise<Uint8Array> {
  const { item, conteudo } = det;
  const controlado = item.natureza === 'controlado';
  const departamento = departamentoDe(item.codigo);
  const nome = (id: string) => pessoas.find(p => p.id === id)?.nome ?? id;

  const p = await Pdf.novo();
  const w = new Escritor(p, { departamento, titulo: item.titulo, codigo: item.codigo, ...(controlado && letra ? { rev: letra } : {}) }, { rodape: BASE_DOCS });

  if (item.natureza === 'registro') {
    w.ficha([
      [
        { rotulo: 'Registro', valor: item.codigo },
        { rotulo: 'Modelo', valor: item.modelo ?? '' },
      ],
      [
        { rotulo: 'Responsável', valor: nome(item.dono) },
        { rotulo: 'Estado', valor: ESTADOS[item.estado].rotulo },
      ],
      [
        { rotulo: 'Data', valor: dataCurta(item.atualizadoEm) },
        { rotulo: 'Guarda', valor: item.guarda ?? '' },
      ],
    ]);
    w.titulo('1. Resultado');
    w.paragrafo(item.resumo ?? item.titulo, { cru: true });
    if (item.nota) w.nota(item.nota);
  } else if (controlado && conteudo) {
    for (const s of conteudo.secoes) {
      w.titulo(s.titulo);
      const reqs = s.linhas.filter(l => l.id && vale(l.desde, letra));
      const prosa = s.linhas.filter(l => !l.id);
      for (const l of prosa) w.paragrafo(textoNa(l, letra), { cru: true, depois: 3 });
      if (reqs.length)
        w.tabela(
          [
            { rotulo: 'ID', largura: 0.9, negrito: true },
            { rotulo: 'Requisito', largura: 6 },
          ],
          reqs.map(l => [l.id!, textoNa(l, letra)]),
        );
    }
    const ultima = Number(/^(\d+)\./.exec(conteudo.secoes.at(-1)?.titulo ?? '')?.[1] ?? conteudo.secoes.length);
    historico(w, det.revisoes, letra, ultima + 1);
  } else if (controlado) {
    w.titulo('1. Objetivo');
    w.paragrafo(`${item.resumo ?? item.titulo}`, { cru: true });
    w.titulo('2. Aplicação');
    w.paragrafo(`${item.subtipo} de aplicação ${departamento === 'Geral' || departamento === 'NeuroDynamics PD&I' ? 'geral na NeuroDynamics PD&I' : `no ${departamento}`}.`, { cru: true });
    const refs = det.ligacoes.filter(l => l.sentido === 'vem-de');
    w.titulo('3. Documentos relacionados');
    if (refs.length) w.tabela([{ rotulo: 'Código', largura: 1.4 }, { rotulo: 'Título', largura: 4.6 }], refs.map(l => [l.codigo, l.titulo]));
    else w.paragrafo('Não aplicável.', { cru: true });
    historico(w, det.revisoes, letra, 4);
  } else {
    w.ficha([
      [
        { rotulo: 'Código', valor: item.codigo },
        { rotulo: 'Natureza', valor: NATUREZAS[item.natureza].rotulo },
      ],
      [
        { rotulo: 'Responsável', valor: nome(item.dono) },
        { rotulo: 'Versão', valor: item.revisao ?? item.formato ?? '' },
      ],
    ]);
    w.titulo('1. Descrição');
    w.paragrafo(item.resumo ?? item.titulo, { cru: true });
    if (item.natureza === 'midia' && item.midia) {
      w.espaco(4);
      w.moldura(`Arquivo de mídia (${item.formato ?? ''}${item.tamanho ? `, ${item.tamanho}` : ''}): ${item.midia.local}, ${dataCurta(item.midia.capturadaEm)}.`, { minimo: 6 });
    }
  }

  w.espaco(4);
  w.paragrafo('Arquivo de demonstração, escrito pelo cofre simulado do NRO Docs no modelo NRO-PUB-002.', { cru: true, tamanho: 8, cor: CINZA, alinhar: 'left' });

  const natureza = item.natureza === 'registro' ? 'registro' : 'documento';
  rodape(p, { nota: notaDaClasse(item.classe, departamento, natureza) });

  p.doc.setTitle(`${item.codigo}${controlado && letra ? ` Rev. ${letra}` : ''} ${item.titulo}`);
  p.doc.setAuthor('NeuroDynamics PD&I');
  p.doc.setSubject(`${NATUREZAS[item.natureza].rotulo}, classe ${CLASSES[item.classe].rotulo.toLowerCase()}`);
  p.doc.setProducer('NRO Docs, cofre de demonstração');
  p.doc.setCreator('NRO Docs');
  return p.salvar();
}

/** A linha existe na revisão pedida? */
function vale(desde: string | undefined, letra: string) {
  return !desde || !letra || compararLetras(letra, desde) >= 0;
}

/** O texto da linha na revisão pedida: o novo, se a revisão já o traz. */
function textoNa(l: { texto: string; novo?: { letra: string; texto: string } }, letra: string) {
  return l.novo && letra && compararLetras(letra, l.novo.letra) >= 0 ? l.novo.texto : l.texto;
}

/* O histórico de revisões no fim do documento: até a revisão do arquivo. */
function historico(w: Escritor, revisoes: Revisao[], letra: string, n: number) {
  const ate = revisoes.filter(r => (r.letra === letra || !r.proposta) && compararLetras(r.letra, letra) <= 0).reverse();
  if (!ate.length) return;
  w.titulo(`${n}. Histórico de revisões`);
  w.tabela(
    [
      { rotulo: 'Rev.', largura: 0.6, alinhar: 'center' },
      { rotulo: 'Data', largura: 1.1 },
      { rotulo: 'Change Order', largura: 1.2 },
      { rotulo: 'Descrição', largura: 4.6 },
    ],
    ate.map(r => [r.letra, r.data ? dataCurta(r.data) : 'Proposta', r.ordem ?? '', r.resumo]),
  );
}
