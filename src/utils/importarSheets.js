import { writeBatch, doc } from "firebase/firestore";
import { db } from "../firebase";

export async function importarDoSheets(csvUrl) {
  let texto = null;

  const urls = [
    csvUrl,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(csvUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(csvUrl)}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, { mode: "cors" });
      if (res.ok) {
        const t = await res.text();
        if (t && t.length > 10 && !t.trim().startsWith("<")) { texto = t; break; }
      }
    } catch (e) { continue; }
  }

  if (!texto) throw new Error("Não foi possível acessar a planilha. Verifique se está publicada como CSV.");

  const linhas = texto.trim().split("\n").map(l => l.split(",").map(c => c.trim().replace(/^"|"$/g, "").trim()));
  if (linhas.length < 2) throw new Error("Planilha vazia ou sem dados.");

  const header = linhas[0].map(h => h.toLowerCase().replace(/\s+/g,"_").replace(/[^a-z_]/g,""));
  const idx = {
    turma:   header.findIndex(h => h.includes("turma")),
    nome:    header.findIndex(h => h.includes("nome") || h.includes("aluno")),
    numero:  header.findIndex(h => h.includes("numero") || h.includes("nmero")),
    isencao: header.findIndex(h => h.includes("isencao") || h.includes("isen")),
    motivo:  header.findIndex(h => h.includes("motivo")),
  };

  if (idx.turma === -1 || idx.nome === -1)
    throw new Error(`Colunas obrigatórias não encontradas. Cabeçalhos detectados: ${header.join(", ")}`);

  // Agrupa por turma para numerar corretamente
  const porTurma = {};
  linhas.slice(1).filter(l => l[idx.nome] && l[idx.nome].trim()).forEach(l => {
    const turma = (l[idx.turma] || "").trim();
    if (!turma) return;
    if (!porTurma[turma]) porTurma[turma] = [];
    porTurma[turma].push(l);
  });

  const alunos = [];
  Object.keys(porTurma).forEach(turma => {
    porTurma[turma].forEach((l, posicao) => {
      const numPlanilha = idx.numero !== -1 ? parseInt(l[idx.numero]) : NaN;
      // Se número for 0 ou inválido, usa posição + 1
      const numero = (!isNaN(numPlanilha) && numPlanilha > 0) ? numPlanilha : posicao + 1;
      alunos.push({
        turma,
        nome: (l[idx.nome] || "").trim(),
        numero,
        isencaoMedica: ["sim","true","1","s","yes"].includes((l[idx.isencao] || "").toLowerCase().trim()),
        motivoMedico: idx.motivo !== -1 ? (l[idx.motivo] || "").trim() : "",
        ativo: true,
      });
    });
  });

  if (!alunos.length) throw new Error("Nenhum aluno encontrado na planilha.");

  const BATCH_SIZE = 400;
  for (let i = 0; i < alunos.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    alunos.slice(i, i + BATCH_SIZE).forEach(aluno => {
      const id = `${aluno.turma}_${String(aluno.numero).padStart(3,"0")}`;
      batch.set(doc(db,"alunos",id), aluno, { merge: true });
    });
    await batch.commit();
  }

  return { total: alunos.length, turmas: [...new Set(alunos.map(a => a.turma))] };
}
