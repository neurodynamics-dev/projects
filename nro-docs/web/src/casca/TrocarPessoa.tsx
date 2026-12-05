import { PERSONAS } from '../api/simulada/dados';
import { useNomes, useRestaurar, useSessao, useTrocarPessoa } from '../api/consultas';
import { Avatar, Botao, cx } from '../ui/base';
import { Dialogo, useToast } from '../ui/sobreposicoes';

/* Só na demonstração: ver as mesmas telas pelos olhos de outra pessoa,
   e recomeçar a história do zero. */
export function TrocarPessoa({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const { data: sessao } = useSessao();
  const { pessoa } = useNomes();
  const trocar = useTrocarPessoa();
  const restaurar = useRestaurar();
  const toast = useToast();

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Ver o Docs pelos olhos de"
      acoes={
        <>
          <Botao
            onClick={async () => {
              try {
                await restaurar.mutateAsync();
                toast('A história voltou ao começo: 04/12/2026, 09:10.', 'info');
                aoFechar();
              } catch {
                toast('Não deu para recomeçar a história.', 'erro');
              }
            }}
          >
            Recomeçar a história
          </Botao>
          <Botao onClick={aoFechar}>
            Fechar
          </Botao>
        </>
      }
    >
      <p>Cada pessoa vê a mesa, as aprovações e os avisos que são dela. O que uma faz, a outra vê.</p>
      <div className="personas">
        {PERSONAS.map(p => {
          const pe = pessoa(p.id);
          const atual = sessao?.pessoa.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              className={cx('persona', atual && 'on')}
              aria-pressed={atual}
              onClick={async () => {
                try {
                  const s = await trocar.mutateAsync(p.id);
                  toast(`Agora você está como ${s.pessoa.nome}.`, 'ok');
                  aoFechar();
                } catch {
                  toast('Não deu para trocar de pessoa.', 'erro');
                }
              }}
            >
              <Avatar nome={pe?.nome ?? p.id} tamanho={36} />
              <span>
                <b>{pe?.nome}</b>
                <small>{pe?.papel}</small>
                <span className="porque">{p.porque}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Dialogo>
  );
}
