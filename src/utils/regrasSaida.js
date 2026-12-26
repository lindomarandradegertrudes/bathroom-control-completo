// Regras de saída simultânea ao banheiro. Altere os valores aqui se precisar.
export const LIMITE_ESCOLA = 5;        // máx. de alunos fora ao mesmo tempo (escola inteira)
export const LIMITE_POR_TURMA = 1;     // máx. de alunos da mesma turma fora ao mesmo tempo
export const TEMPO_AUSENCIA_MIN = 5;   // após esse tempo, o aluno é considerado de volta

const TEMPO_MS = TEMPO_AUSENCIA_MIN * 60 * 1000;

// Retorna os alunos considerados fora agora (um por aluno, a saída mais recente dentro do prazo).
// `saidas` vem de todas as turmas, da mais recente para a mais antiga.
export function alunosForaAgora(saidas, agora = Date.now()) {
  const vistos = new Set();
  const fora = [];
  for (const s of saidas) {
    if (vistos.has(s.alunoId)) continue;
    vistos.add(s.alunoId);
    // criadoEm é null por instantes logo após registrar (serverTimestamp pendente): conta como agora.
    const inicio = s.criadoEm ? s.criadoEm.toDate().getTime() : agora;
    const decorrido = agora - inicio;
    if (decorrido < TEMPO_MS) {
      fora.push({
        alunoId: s.alunoId, nomeAluno: s.nomeAluno, turma: s.turma,
        restanteSeg: Math.max(0, Math.ceil((TEMPO_MS - decorrido) / 1000)),
      });
    }
  }
  return fora;
}

// Lista de avisos para o professor antes de liberar `aluno`. Vazio = pode liberar.
// Alunos com isenção médica nunca recebem aviso (mas ocupam vaga em `fora`).
export function avisosLiberacao(fora, aluno) {
  if (aluno.isencaoMedica) return [];
  const avisos = [];
  if (fora.length >= LIMITE_ESCOLA) {
    const prox = Math.min(...fora.map(f => f.restanteSeg));
    avisos.push(`Limite de ${LIMITE_ESCOLA} alunos fora ao mesmo tempo atingido. Próxima vaga em ${formatarTempo(prox)}.`);
  }
  const daTurma = fora.filter(f => f.turma === aluno.turma && f.alunoId !== aluno.id);
  if (daTurma.length >= LIMITE_POR_TURMA) {
    const prox = Math.min(...daTurma.map(f => f.restanteSeg));
    avisos.push(`${daTurma[0].nomeAluno} da mesma turma ainda está fora. Aguarde ${formatarTempo(prox)}.`);
  }
  return avisos;
}

export function formatarTempo(seg) {
  const m = Math.floor(seg / 60), s = seg % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
