import { PERSONAS } from '../api/simulada/dados';
import { useNomes, useRestaurar, useSessao, useTrocarPessoa } from '../api/consultas';
import { Avatar, Botao, cx } from '../ui/base';
import { Dialogo, useToast } from '../ui/sobreposicoes';

/* Só na demonstração: a sessão de outra pessoa (cada uma com as
   pendências e as permissões dela) e a restauração dos dados. */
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
      titulo="Pessoa da sessão"
      acoes={
        <>
          <Botao
            onClick={async () => {
              try {
                await restaurar.mutateAsync();
                toast('Dados restaurados: 04/12/2026, 09:10.', 'info');
                aoFechar();
              } catch {
                toast('Falha ao restaurar os dados.', 'erro');
              }
            }}
          >
            Restaurar dados
          </Botao>
          <Botao onClick={aoFechar}>
            Fechar
          </Botao>
        </>
      }
    >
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
                  toast(`Sessão: ${s.pessoa.nome}.`, 'ok');
                  aoFechar();
                } catch {
                  toast('Falha ao trocar a pessoa da sessão.', 'erro');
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
