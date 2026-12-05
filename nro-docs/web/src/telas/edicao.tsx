import { useState } from 'react';
import { useCheckin, useCheckout, useDesfazerCheckout, useNomes, useSessao } from '../api/consultas';
import type { OrdemMudanca, OrdemResumo, Revisao } from '../dominio/tipos';
import { EDICAO, MOTIVO_LOCK, estadoEdicao, rotuloIteracao, semCheckin, semCheckout } from '../dominio/edicao';
import { dataHora } from '../dominio/datas';
import { Botao, Campo, PillDef } from '../ui/base';
import { Dica } from '../ui/dica';
import { Dialogo, useToast } from '../ui/sobreposicoes';

/* Check-out, check-in e undo check-out da cópia de trabalho de um item
   no branch de uma Change Order. As regras ficam em dominio/edicao; aqui,
   os botões, o diálogo do check-in e a confirmação do undo. */

type OrdemEdicao = Pick<OrdemMudanca, 'codigo' | 'estado' | 'lock' | 'dona'> | OrdemResumo;

export const DEFINE_EDICAO =
  'Check-out: edição exclusiva da cópia de trabalho do item no branch da Change Order. Check-in: grava a edição como iteração nova (D.1, D.2...) e libera a cópia. Undo check-out: descarta a edição desde o último check-in. Lock: branch fechado para check-out, na submissão ou pela Qualidade.';

/** O estado de edição do item no branch, com a definição no ícone. */
export function PillEdicao({ proposta, ordem }: { proposta: Revisao | undefined; ordem: OrdemEdicao | undefined }) {
  const e = EDICAO[estadoEdicao(proposta, ordem)];
  return (
    <PillDef tom={e.tom} define={e.define}>
      {e.rotulo}
    </PillDef>
  );
}

export function AcoesEdicao({ item, ordem, proposta, mini = true }: { item: string; ordem: OrdemEdicao; proposta: Revisao | undefined; mini?: boolean }) {
  const { data: sessao } = useSessao();
  const { nome } = useNomes();
  const checkout = useCheckout();
  const checkin = useCheckin();
  const desfazer = useDesfazerCheckout();
  const toast = useToast();
  const [dlgCheckin, setDlgCheckin] = useState(false);
  const [dlgDesfazer, setDlgDesfazer] = useState(false);
  const [nota, setNota] = useState('');
  const [arquivo, setArquivo] = useState('');
  const [tentou, setTentou] = useState(false);

  const eu = sessao?.pessoa;
  if (!eu || !proposta) return null;
  const meu = proposta.checkout?.pessoa === eu.id;
  const motivoCheckout = semCheckout(proposta, ordem, eu, nome);
  const podeDesfazer = !semCheckin(proposta, eu, true);
  const forcado = !!proposta.checkout && !meu && podeDesfazer;
  const proxima = `${proposta.letra}.${(proposta.iteracoes?.length ? proposta.iteracoes[proposta.iteracoes.length - 1]!.n : 0) + 1}`;
  const notaCurta = nota.trim().length < 6;

  const fazerCheckout = async () => {
    try {
      await checkout.mutateAsync({ item, ordem: ordem.codigo });
      toast(`Check-out: ${item}, branch ${ordem.codigo}.`, 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no check-out.', 'erro');
    }
  };

  const fazerCheckin = async () => {
    setTentou(true);
    if (notaCurta) return;
    try {
      await checkin.mutateAsync({ item, ordem: ordem.codigo, nota: nota.trim(), ...(arquivo ? { arquivo } : {}) });
      toast(`Check-in: ${item}, iteração ${proxima}.`, 'ok');
      setDlgCheckin(false);
      setNota('');
      setArquivo('');
      setTentou(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no check-in.', 'erro');
    }
  };

  const fazerDesfazer = async () => {
    try {
      await desfazer.mutateAsync({ item, ordem: ordem.codigo });
      toast(`Undo check-out: ${item}. Edição descartada.`, 'info');
      setDlgDesfazer(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no undo check-out.', 'erro');
    }
  };

  return (
    <span className="acoes-edicao">
      {!proposta.checkout && !motivoCheckout && (
        <Botao mini={mini} onClick={() => void fazerCheckout()} disabled={checkout.isPending}>
          {checkout.isPending ? 'Check-out...' : 'Check-out'}
        </Botao>
      )}
      {meu && (
        <>
          <Botao mini={mini} variante="solid" onClick={() => setDlgCheckin(true)}>
            Check-in
          </Botao>
          <Botao mini={mini} onClick={() => setDlgDesfazer(true)}>
            Undo check-out
          </Botao>
        </>
      )}
      {forcado && (
        <Botao mini={mini} variante="danger" onClick={() => setDlgDesfazer(true)}>
          Undo check-out
        </Botao>
      )}
      {motivoCheckout && !meu && !forcado && (
        <span className="indisponivel">
          Check-out indisponível
          <Dica texto={motivoCheckout} rotulo="Check-out indisponível: motivo" />
        </span>
      )}

      <Dialogo
        aberto={dlgCheckin}
        aoFechar={() => setDlgCheckin(false)}
        titulo={`Check-in: ${item}, iteração ${proxima}`}
        acoes={
          <>
            <Botao onClick={() => setDlgCheckin(false)}>Cancelar</Botao>
            <Botao variante="solid" onClick={() => void fazerCheckin()} disabled={checkin.isPending}>
              {checkin.isPending ? 'Check-in...' : 'Check-in'}
            </Botao>
          </>
        }
      >
        <div className="dlg-corpo">
          <Campo rotulo="Nota de check-in" dica="Nota de check-in: descrição da alteração desta iteração. Registrada no histórico do branch. Mínimo de seis caracteres." erro={tentou && notaCurta ? 'Nota de check-in: mínimo de seis caracteres.' : undefined}>
            {id => <textarea id={id} rows={3} value={nota} onChange={e => setNota(e.target.value)} placeholder="Requisito 4.3 com o critério de 45 s" />}
          </Campo>
          <Campo rotulo="Arquivo (opcional)" dica="Arquivo da cópia de trabalho: .docx do modelo NRO-PUB-002. Na demonstração, somente o nome do arquivo é registrado." nota={arquivo || undefined}>
            {id => <input id={id} type="file" accept=".docx,.pdf" onChange={e => setArquivo(e.target.files?.[0]?.name ?? '')} />}
          </Campo>
        </div>
      </Dialogo>

      <Dialogo
        aberto={dlgDesfazer}
        aoFechar={() => setDlgDesfazer(false)}
        titulo={`Undo check-out: ${item}`}
        acoes={
          <>
            <Botao onClick={() => setDlgDesfazer(false)}>Cancelar</Botao>
            <Botao variante="danger" onClick={() => void fazerDesfazer()} disabled={desfazer.isPending}>
              Undo check-out
            </Botao>
          </>
        }
      >
        <p className="dlg-txt">
          Edição desde a iteração {rotuloIteracao(proposta)} descartada{forcado && proposta.checkout ? `. Check-out de ${nome(proposta.checkout.pessoa)} desde ${dataHora(proposta.checkout.em)}` : ''}. A cópia de trabalho volta a Available.
        </p>
      </Dialogo>
    </span>
  );
}

/** A linha de situação do lock do branch: motivo, quem e quando. */
export function TextoLock({ lock }: { lock: NonNullable<OrdemMudanca['lock']> }) {
  const { nome } = useNomes();
  return (
    <span>
      {MOTIVO_LOCK[lock.motivo]}: {nome(lock.pessoa)}, {dataHora(lock.em)}
      {lock.nota ? `. ${lock.nota}` : ''}
    </span>
  );
}
